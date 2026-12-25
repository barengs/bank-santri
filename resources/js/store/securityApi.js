import { baseApi } from './baseApi';

export const securityApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        getSidebar: builder.query({
            query: () => '/sidebar',
            providesTags: ['Sidebar'],
        }),
        getMenus: builder.query({
            query: () => '/security/menus',
            providesTags: ['Menu'],
        }),
        getRoles: builder.query({
            query: () => '/security/roles',
            providesTags: ['Role'],
        }),
        syncRoleMenus: builder.mutation({
            query: ({ id, roleId, menu_ids }) => ({
                url: `/security/roles/${id || roleId}/sync-menus`,
                method: 'POST',
                body: { menu_ids },
            }),
            invalidatesTags: ['Role', 'Sidebar'],
        }),
        syncRolePermissions: builder.mutation({
            query: ({ id, roleId, permission_ids }) => ({
                url: `/security/roles/${id || roleId}/sync-permissions`,
                method: 'POST',
                body: { permission_ids },
            }),
            invalidatesTags: ['Role'],
        }),
        getPermissions: builder.query({
            query: () => '/security/permissions',
            providesTags: ['Permission'],
        }),
        createRole: builder.mutation({
            query: (body) => ({
                url: '/security/roles',
                method: 'POST',
                body,
            }),
            invalidatesTags: ['Role'],
        }),
        updateRole: builder.mutation({
            query: ({ id, ...body }) => ({
                url: `/security/roles/${id}`,
                method: 'PUT',
                body,
            }),
            invalidatesTags: ['Role', 'Sidebar'],
        }),
        destroyRole: builder.mutation({
            query: (id) => ({
                url: `/security/roles/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['Role', 'Sidebar'],
        }),
        getActivityLogs: builder.query({
            query: ({
                page = 1,
                per_page = 20,
                search = '',
                log_name = '',
                http_method = '',
                status = '',
                event = '',
                start_date = '',
                end_date = '',
            } = {}) => {
                const params = new URLSearchParams();
                params.set('page', String(page));
                params.set('per_page', String(per_page));
                if (search) params.set('search', search);
                if (log_name) params.set('log_name', log_name);
                if (http_method) params.set('http_method', http_method);
                if (status) params.set('status', status);
                if (event) params.set('event', event);
                if (start_date) params.set('start_date', start_date);
                if (end_date) params.set('end_date', end_date);
                return `/security/activity-logs?${params.toString()}`;
            },
            providesTags: ['ActivityLog'],
        }),
        getActivityLogDetail: builder.query({
            query: (id) => `/security/activity-logs/${id}`,
            providesTags: ['ActivityLog'],
        }),
    }),
});

export const {
    useGetSidebarQuery,
    useGetMenusQuery,
    useGetRolesQuery,
    useSyncRoleMenusMutation,
    useSyncRolePermissionsMutation,
    useGetPermissionsQuery,
    useCreateRoleMutation,
    useUpdateRoleMutation,
    useDestroyRoleMutation,
    useGetActivityLogsQuery,
    useGetActivityLogDetailQuery,
} = securityApi;
