import { baseApi } from './baseApi';

export const transactionApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        getTransactions: builder.query({
            query: (params) => ({
                url: '/main/transaction',
                params,
            }),
            providesTags: ['Transaction'],
        }),
        getAccountTransactions: builder.query({
            query: (arg) => {
                if (typeof arg === 'string') {
                    return `/main/account/${arg}/transactions`;
                }
                const { accountNumber, ...params } = arg || {};
                return {
                    url: `/main/account/${accountNumber}/transactions`,
                    params,
                };
            },
            providesTags: (result, error, arg) => {
                const acc = typeof arg === 'string' ? arg : arg?.accountNumber;
                return [{ type: 'Transaction', id: `account-${acc}` }];
            },
        }),
        cashDeposit: builder.mutation({
            query: (data) => ({
                url: '/main/transaction/cash-deposit',
                method: 'POST',
                body: data,
            }),
            invalidatesTags: ['Transaction', 'Account', 'Dashboard'],
        }),
        cashWithdrawal: builder.mutation({
            query: (data) => ({
                url: '/main/transaction/cash-withdrawal',
                method: 'POST',
                body: data,
            }),
            invalidatesTags: ['Transaction', 'Account', 'Dashboard'],
        }),
        fundTransfer: builder.mutation({
            query: (data) => ({
                url: '/main/transaction/fund-transfer',
                method: 'POST',
                body: data,
            }),
            invalidatesTags: ['Transaction', 'Account', 'Dashboard'],
        }),
        getTransactionDetail: builder.query({
            query: (id) => `/main/transaction/${id}`,
            providesTags: (result, error, id) => [{ type: 'Transaction', id }],
        }),
        activateTransaction: builder.mutation({
            query: ({ id, ...data }) => ({
                url: `/main/transaction/${id}/activate`,
                method: 'PUT',
                body: data,
            }),
            invalidatesTags: ['Transaction', 'Account', 'Dashboard'],
        }),
        createTransaction: builder.mutation({
            query: (data) => ({
                url: '/main/transaction',
                method: 'POST',
                body: data,
            }),
            invalidatesTags: ['Transaction', 'Account', 'Dashboard'],
        }),
        reverseTransaction: builder.mutation({
            query: ({ id, reason }) => ({
                url: `/main/transaction/${id}/reverse`,
                method: 'POST',
                body: { reason },
            }),
            invalidatesTags: ['Transaction', 'Account', 'Dashboard'],
        }),
    }),
});

export const { 
    useGetTransactionsQuery, 
    useGetAccountTransactionsQuery,
    useGetTransactionDetailQuery,
    useCashDepositMutation, 
    useCashWithdrawalMutation,
    useFundTransferMutation,
    useActivateTransactionMutation,
    useCreateTransactionMutation,
    useReverseTransactionMutation
} = transactionApi;
