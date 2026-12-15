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
