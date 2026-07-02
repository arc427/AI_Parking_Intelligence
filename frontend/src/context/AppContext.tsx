'use client';
import { createContext, useContext, useState, ReactNode } from 'react';

interface FilterState {
  area: string;
  dateFrom: string;
  dateTo: string;
  severity: string;
  station: string;
}

interface AppContextType {
  filters: FilterState;
  setFilters: (f: Partial<FilterState>) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
}

const defaultFilters: FilterState = {
  area: 'All Areas',
  dateFrom: '2024-01-01',
  dateTo: '2024-04-08',
  severity: 'ALL',
  station: 'All Stations',
};

const AppContext = createContext<AppContextType>({
  filters: defaultFilters,
  setFilters: () => {},
  sidebarCollapsed: false,
  setSidebarCollapsed: () => {},
});

export function AppProvider({ children }: { children: ReactNode }) {
  const [filters, setFiltersState] = useState<FilterState>(defaultFilters);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const setFilters = (f: Partial<FilterState>) =>
    setFiltersState(prev => ({ ...prev, ...f }));

  return (
    <AppContext.Provider value={{ filters, setFilters, sidebarCollapsed, setSidebarCollapsed }}>
      {children}
    </AppContext.Provider>
  );
}

export const useAppContext = () => useContext(AppContext);
