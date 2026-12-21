import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { EMPTY_FILTER } from "@/domain/filter";
import type { Filter } from "@/domain/types";

interface FilterApi {
  readonly filter: Filter;
  setFilter(next: Filter | ((f: Filter) => Filter)): void;
}

const FilterContext = createContext<FilterApi | null>(null);

export function FilterProvider({ children, initial = EMPTY_FILTER }: { children: ReactNode; initial?: Filter }) {
  const [filter, setFilter] = useState<Filter>(initial);
  const api = useMemo(() => ({ filter, setFilter }), [filter]);
  return <FilterContext.Provider value={api}>{children}</FilterContext.Provider>;
}

export function useFilter(): FilterApi {
  const api = useContext(FilterContext);
  if (!api) throw new Error("useFilter needs a FilterProvider");
  return api;
}
