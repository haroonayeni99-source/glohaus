"use client";
import { createContext, useContext } from "react";
export const PublicNavigationOwner = createContext(false);
export function useLayoutPublicNavigation() {
  return useContext(PublicNavigationOwner);
}
