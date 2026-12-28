export function useRouter() {
  return {
    refresh() {},
    replace(href: string) {
      localStorage.setItem("ui-audit-last-navigation", href);
    },
    push(href: string) {
      localStorage.setItem("ui-audit-last-navigation", href);
    },
  };
}

export function usePathname() {
  return location.pathname;
}

// Match Next's terminating server redirect rather than silently continuing render.
export function redirect(href: string): never {
  throw new Error(`NEXT_REDIRECT:${href}`);
}
