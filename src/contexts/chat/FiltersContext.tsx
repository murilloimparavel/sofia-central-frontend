import React, { createContext, useContext, useReducer, useCallback, useMemo, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import { chatService } from '@/services/chat/chatService';
import { extractConversationsData } from '@/utils/chat/responseHelpers';
import { ConversationFilter, QuickFilterTab, Conversation, ConversationsQuery } from '@/types/chat/api';
import { PaginationMeta } from '@/types/core';
import { useLanguage } from '@/hooks/useLanguage';
import { useAuthStore } from '@/store/authStore';
import { useAppDataStore } from '@/store/appDataStore';
import {
  getConversationQueryCache,
  getConversationQueryCacheRevision,
  replayConversationQueryEvents,
  setConversationQueryCache,
} from '@/utils/chat/conversationQueryCache';
import {
  convertFiltersToApiFormat,
  convertFiltersToUrlParams,
  shouldUseAdvancedFilters,
  createSearchFilter,
  combineSearchWithFilters,
} from '@/utils/chat/filterConverters';

interface FiltersState {
  // Filters
  activeFilters: ConversationFilter[];
  quickFilterTab: QuickFilterTab;
  searchTerm: string;
  isApplyingFilters: boolean;
  pendingFilters?: ConversationFilter[];
}

type FiltersAction =
  | { type: 'SET_ACTIVE_FILTERS'; payload: ConversationFilter[] }
  | { type: 'SET_QUICK_FILTER_TAB'; payload: QuickFilterTab }
  | { type: 'SET_SEARCH_TERM'; payload: string }
  | { type: 'SET_APPLYING_FILTERS'; payload: boolean; pendingFilters?: ConversationFilter[] };

// 🎯 FILTRO PADRÃO = "All": todos os status (status=all). EXPLÍCITO (nunca [])
// para o matcher de realtime fazer match-all sem vazar; status é navegação
// (chips), não filtro. Baseline do realtime + alvo do "Limpar filtros".
export const DEFAULT_FILTER: ConversationFilter = {
  attribute_key: 'status',
  filter_operator: 'equal_to',
  values: ['all'],
  query_operator: 'and',
};

const initialState: FiltersState = {
  activeFilters: [DEFAULT_FILTER],
  quickFilterTab: 'all',
  searchTerm: '',
  isApplyingFilters: false,
};

function filtersReducer(state: FiltersState, action: FiltersAction): FiltersState {
  switch (action.type) {
    case 'SET_ACTIVE_FILTERS':
      return {
        ...state,
        activeFilters: action.payload,
      };

    case 'SET_QUICK_FILTER_TAB':
      return {
        ...state,
        quickFilterTab: action.payload,
      };

    case 'SET_SEARCH_TERM':
      return {
        ...state,
        searchTerm: action.payload,
      };

    case 'SET_APPLYING_FILTERS':
      return {
        ...state,
        isApplyingFilters: action.payload,
        pendingFilters: action.pendingFilters,
      };

    default:
      return state;
  }
}

interface FiltersContextValue {
  state: FiltersState;

  // Filter actions
  setFilters: (filters: ConversationFilter[]) => void;
  applyFilters: (
    filters: ConversationFilter[],
    onSuccess: (conversations: Conversation[], pagination: PaginationMeta, query?: ConversationsQuery) => void,
    onError: (error: string) => void,
  ) => Promise<void>;
  applySearch: (
    searchTerm: string,
    onSuccess: (conversations: Conversation[], pagination: PaginationMeta, query?: ConversationsQuery) => void,
    onError: (error: string) => void,
  ) => Promise<void>;
  setQuickFilter: (tab: QuickFilterTab) => void;
  setSearchTerm: (term: string) => void;

  // Computed values
  hasActiveFilters: boolean;
  hasSearch: boolean;
}

const FiltersContext = createContext<FiltersContextValue | undefined>(undefined);

export function FiltersProvider({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage('chat');
  const userId = useAuthStore(store => store.currentUser?.id);
  const accountId = useAppDataStore(store => store.account?.id);
  const [state, dispatch] = useReducer(filtersReducer, initialState);
  const latestRequestRef = useRef(0);
  const activeRead = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      latestRequestRef.current += 1;
      activeRead.current?.abort();
    };
  }, []);

  // Um cache fresco substitui a lista uma única vez e não dispara REST. Quando
  // expira, a lista atual permanece visível até a resposta chegar, evitando o
  // ciclo cache→rede que causava flash e mudança brusca do scroll.
  const resolveQuery = useCallback(async (
    query: ConversationsQuery,
    requestId: number,
    onSuccess: (conversations: Conversation[], pagination: PaginationMeta, query: ConversationsQuery) => void,
    pendingFilters?: ConversationFilter[],
  ): Promise<boolean> => {
    // Cancel the superseded read even when the next tab is already cached.
    activeRead.current?.abort();
    activeRead.current = null;
    if (useAuthStore.getState().currentUser?.id !== userId) return false;
    // Na abertura, a conta pode chegar enquanto a lista já carrega. Adoção é
    // permitida apenas de conta ausente para definida; troca de conta/sessão
    // descarta a resposta antiga.
    let requestAccountId = accountId;
    const initialAccountId = useAppDataStore.getState().account?.id;
    if (requestAccountId !== initialAccountId) {
      if (requestAccountId == null && initialAccountId != null) requestAccountId = initialAccountId;
      else return false;
    }
    const cached = getConversationQueryCache(userId, requestAccountId, query);
    if (cached) {
      if (requestId !== latestRequestRef.current) return false;
      onSuccess(cached.conversations, cached.pagination, query);
      return true;
    }

    const controller = new AbortController();
    activeRead.current = controller;
    dispatch({ type: 'SET_APPLYING_FILTERS', payload: true, pendingFilters });
    const canContinue = () => {
      const liveAccountId = useAppDataStore.getState().account?.id;
      return mountedRef.current && requestId === latestRequestRef.current &&
        useAuthStore.getState().currentUser?.id === userId &&
        (liveAccountId === requestAccountId ||
          (requestAccountId == null && liveAccountId != null));
    };
    const fetchQuery = () => query.kind === 'filter'
      ? chatService.filterConversations(query.request, controller.signal)
      : chatService.getConversations(query.params, controller.signal);
    // Uma consulta em voo recebe um journal limitado dos eventos posteriores.
    // If a response cannot be reconciled safely, wait for realtime activity
    // to settle and retry within a bounded window. Never apply or cache stale data.
    const retryDeadline = Date.now() + 8_000;
    let attempt = 0;
    while (canContinue() && Date.now() < retryDeadline) {
      attempt += 1;
      const liveAccountId = useAppDataStore.getState().account?.id;
      if (requestAccountId == null && liveAccountId != null) requestAccountId = liveAccountId;
      const cacheRevision = getConversationQueryCacheRevision();
      const response = await fetchQuery();
      if (!canContinue()) return false;
      const sameAccount = useAppDataStore.getState().account?.id === requestAccountId;
      const extracted = extractConversationsData(response);
      if (sameAccount) {
        const entry = { ...extracted, query };
        const safeEntry = cacheRevision === getConversationQueryCacheRevision()
          ? entry
          : replayConversationQueryEvents(userId, requestAccountId, cacheRevision, entry);
        if (safeEntry) {
          onSuccess(safeEntry.conversations, safeEntry.pagination, query);
          setConversationQueryCache(userId, requestAccountId, safeEntry);
          return true;
        }
      }
      // Back off between requests and restart the quiet window when realtime
      // writes continue. Polling is bounded by the overall deadline.
      let observedRevision = getConversationQueryCacheRevision();
      let quietSince = Date.now();
      const quietDuration = Math.min(250 * attempt, 1_500);
      while (canContinue() && Date.now() < retryDeadline) {
        await new Promise(resolve => setTimeout(resolve, Math.min(50, retryDeadline - Date.now())));
        if (!canContinue()) return false;
        const currentRevision = getConversationQueryCacheRevision();
        if (currentRevision !== observedRevision) {
          observedRevision = currentRevision;
          quietSince = Date.now();
        } else if (Date.now() - quietSince >= quietDuration) {
          break;
        }
      }
    }
    if (!canContinue()) return false;
    // Realtime remained too active to establish a safe snapshot. Preserve the
    // current list and report that the user can explicitly retry the query.
    throw new Error('A lista está recebendo atualizações. Clique na aba novamente para tentar carregar uma versão atual.');
  }, [userId, accountId]);

  // Filter actions
  const setFilters = useCallback((filters: ConversationFilter[]) => {
    dispatch({ type: 'SET_ACTIVE_FILTERS', payload: filters });
  }, []);

  const applyFilters = useCallback(
    async (
      filters: ConversationFilter[],
      onSuccess: (conversations: Conversation[], pagination: PaginationMeta, query?: ConversationsQuery) => void,
      onError: (error: string) => void,
    ) => {
      const requestId = ++latestRequestRef.current;

      try {
        const query: ConversationsQuery = filters.length === 0
          ? { kind: 'list', params: {} }
          : shouldUseAdvancedFilters(filters)
            ? { kind: 'filter', request: convertFiltersToApiFormat(filters) }
            : { kind: 'list', params: convertFiltersToUrlParams(filters) };
        if (await resolveQuery(query, requestId, onSuccess, filters) && requestId === latestRequestRef.current) {
          dispatch({ type: 'SET_ACTIVE_FILTERS', payload: filters });
        }
      } catch (error) {
        if (requestId !== latestRequestRef.current) return;
        const errorMessage =
          error instanceof Error ? error.message : t('contexts.filters.errors.applyFilters');
        onError(errorMessage);
        toast.error(t('contexts.filters.errors.applyFilters'), {
          description: errorMessage,
        });
      } finally {
        if (requestId === latestRequestRef.current) {
          dispatch({ type: 'SET_APPLYING_FILTERS', payload: false });
        }
      }
    },
    [t, resolveQuery],
  );

  const applySearch = useCallback(
    async (
      searchTerm: string,
      onSuccess: (conversations: Conversation[], pagination: PaginationMeta, query?: ConversationsQuery) => void,
      onError: (error: string) => void,
    ) => {
      const requestId = ++latestRequestRef.current;
      dispatch({ type: 'SET_SEARCH_TERM', payload: searchTerm });

      if (!searchTerm.trim()) {
        // Se busca vazia, recarregar com filtros ativos
        if (state.activeFilters.length > 0) {
          await applyFilters(state.activeFilters, onSuccess, onError);
        } else {
          // Carregar conversas normais
          try {
            await resolveQuery({ kind: 'list', params: {} }, requestId, onSuccess);
          } catch (error) {
            if (requestId !== latestRequestRef.current) return;
            const errorMessage =
              error instanceof Error
                ? error.message
                : t('contexts.filters.errors.loadConversations');
            onError(errorMessage);
          } finally {
            if (requestId === latestRequestRef.current) {
              dispatch({ type: 'SET_APPLYING_FILTERS', payload: false });
            }
          }
        }
        return;
      }

      try {
        const searchParams = createSearchFilter(searchTerm);
        let query: ConversationsQuery;

        // Combinar busca com filtros ativos se houver
        if (state.activeFilters.length > 0) {
          if (shouldUseAdvancedFilters(state.activeFilters)) {
            // Para filtros avançados, incluir busca no payload
            const filterRequest = {
              ...convertFiltersToApiFormat(state.activeFilters),
              q: searchTerm,
            };
            query = { kind: 'filter', request: filterRequest };
          } else {
            const filterParams = convertFiltersToUrlParams(state.activeFilters);
            query = { kind: 'list', params: combineSearchWithFilters(searchParams, filterParams) };
          }
        } else {
          query = { kind: 'list', params: searchParams };
        }

        await resolveQuery(query, requestId, onSuccess);
      } catch (error) {
        if (requestId !== latestRequestRef.current) return;
        const errorMessage =
          error instanceof Error ? error.message : t('contexts.filters.errors.search');
        onError(errorMessage);
        toast.error(t('contexts.filters.errors.search'), {
          description: errorMessage,
        });
      } finally {
        if (requestId === latestRequestRef.current) {
          dispatch({ type: 'SET_APPLYING_FILTERS', payload: false });
        }
      }
    },
    [state.activeFilters, applyFilters, t, resolveQuery],
  );

  const setQuickFilter = useCallback((tab: QuickFilterTab) => {
    dispatch({ type: 'SET_QUICK_FILTER_TAB', payload: tab });
  }, []);

  const setSearchTerm = useCallback((term: string) => {
    dispatch({ type: 'SET_SEARCH_TERM', payload: term });
  }, []);

  // Computed values
  const hasActiveFilters = state.activeFilters.length > 0;
  const hasSearch = state.searchTerm.trim().length > 0;

  const contextValue: FiltersContextValue = useMemo(
    () => ({
      state,
      setFilters,
      applyFilters,
      applySearch,
      setQuickFilter,
      setSearchTerm,
      hasActiveFilters,
      hasSearch,
    }),
    [
      state,
      setFilters,
      applyFilters,
      applySearch,
      setQuickFilter,
      setSearchTerm,
      hasActiveFilters,
      hasSearch,
    ],
  );

  return <FiltersContext.Provider value={contextValue}>{children}</FiltersContext.Provider>;
}

export function useFilters() {
  const context = useContext(FiltersContext);
  if (context === undefined) {
    throw new Error('useFilters must be used within a FiltersProvider');
  }
  return context;
}
