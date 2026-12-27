/** Where the browser gets photos it may see. */
export const photoAddresses = (ids: string[]) => ids.map((id) => `/api/photos/${id}/view`);
