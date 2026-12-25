import { baseApi } from './baseApi';

export const reportApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        getJournal: builder.query({
            query: (params) => ({
                url: '/reports/journal',
                params,
            }),
            providesTags: ['Journal'],
        }),
        getGeneralLedger: builder.query({
            query: (params) => ({
                url: '/reports/general-ledger',
                params,
            }),
            providesTags: ['GeneralLedger'],
        }),
        getTrialBalance: builder.query({
            query: (params) => ({
                url: '/reports/trial-balance',
                params,
            }),
            providesTags: ['TrialBalance'],
        }),
        getProfitLoss: builder.query({
            query: (params) => ({
                url: '/reports/profit-loss',
                params,
            }),
            providesTags: ['ProfitLoss'],
        }),
        getBalanceSheet: builder.query({
            query: (params) => ({
                url: '/reports/balance-sheet',
                params,
            }),
            providesTags: ['BalanceSheet'],
        }),
        getReconciliation: builder.query({
            query: () => '/reports/reconciliation',
            providesTags: ['Reconciliation'],
        }),
        getRekapitulasi: builder.query({
            query: (params) => ({
                url: '/reports/rekapitulasi',
                params,
            }),
            providesTags: ['Rekapitulasi'],
        }),
        getAccountBalances: builder.query({
            query: (params) => ({
                url: '/reports/account-balances',
                params,
            }),
            providesTags: ['Account'],
        }),
        getTransactionReport: builder.query({
            query: (params) => ({
                url: '/reports/transactions',
                params,
            }),
            providesTags: ['Transaction'],
        }),
    }),
});

export const {
    useGetJournalQuery,
    useGetGeneralLedgerQuery,
    useGetTrialBalanceQuery,
    useGetProfitLossQuery,
    useGetBalanceSheetQuery,
    useGetReconciliationQuery,
    useGetRekapitulasiQuery,
    useGetAccountBalancesQuery,
    useLazyGetAccountBalancesQuery,
    useGetTransactionReportQuery,
    useLazyGetTransactionReportQuery,
} = reportApi;
