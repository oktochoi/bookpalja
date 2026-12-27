/** The page-editor PoC has no authentication, so it must never run in production. */
export const labEnabled = () => process.env.NODE_ENV !== "production";

export const isLabPath = (pathname: string) =>
  labEnabled() && /^\/(api\/)?lab(\/|$)/.test(pathname);
