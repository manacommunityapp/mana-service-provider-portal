import type { ServiceProviderApi } from '@manacommunityapp/api-sdk';

export const PROVIDER_PAGE_SIZE = 50;
export async function loadProviderPage(api: Pick<ServiceProviderApi, 'getMyRequests' | 'getMyWorkOrders'>, view: 'requests' | 'work-orders', page: number, communityId?: number) {
  if (!Number.isSafeInteger(page) || page < 0) throw new Error('Invalid provider page.');
  if (communityId !== undefined && (!Number.isSafeInteger(communityId) || communityId <= 0)) throw new Error('Select a valid provider workspace.');
  const result = view === 'requests'
    ? { view, page: await api.getMyRequests(page, PROVIDER_PAGE_SIZE, communityId) }
    : { view, page: await api.getMyWorkOrders(page, PROVIDER_PAGE_SIZE, communityId) };
  if (!Array.isArray(result.page.content) || !Number.isSafeInteger(result.page.totalPages) || result.page.totalPages < 0 || !Number.isSafeInteger(result.page.totalElements) || result.page.totalElements < 0) {
    throw new Error('The provider list response is incomplete. Try refreshing.');
  }
  return result;
}
