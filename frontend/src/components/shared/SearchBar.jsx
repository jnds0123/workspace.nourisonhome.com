import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { searchApi } from '../../api/search';
import { formatRelative } from '../../utils/dateFormat';
import { StatusBadge } from './StatusBadge';

export function SearchBar() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const { data } = useQuery({
    queryKey: ['search', query],
    queryFn: () => searchApi.search(query),
    enabled: query.length >= 2,
    staleTime: 10000,
  });

  const hasResults = data && data.tickets.length;

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') { setOpen(false); setQuery(''); }
  };

  const go = (path) => {
    navigate(path);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative flex-1 max-w-[13rem]">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Search tickets..."
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => query.length >= 2 && setOpen(true)}
          onKeyDown={handleKeyDown}
          className="input pl-9 pr-8 py-2 text-sm w-full"
        />
        {query && (
          <button onClick={() => { setQuery(''); setOpen(false); }} className="absolute right-3 top-1/2 -translate-y-1/2">
            <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
          </button>
        )}
      </div>

      {open && query.length >= 2 && (
        <div className="absolute top-full mt-1 left-0 right-0 bg-white rounded-xl border border-gray-200 shadow-lg z-50 max-h-96 overflow-y-auto">
          {!hasResults ? (
            <p className="px-4 py-6 text-sm text-gray-500 text-center">No results for "{query}"</p>
          ) : (
            <div className="py-2">
              {data.tickets.length > 0 && (
                <div>
                  <p className="px-4 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider">Tickets</p>
                  {data.tickets.map(t => (
                    <button
                      key={t.id}
                      onClick={() => go(`/tickets/${t.id}`)}
                      className="w-full px-4 py-2.5 hover:bg-gray-50 flex items-center gap-3 text-left"
                    >
                      <span className="text-xs font-mono text-gray-400 shrink-0">{t.ticket_number}</span>
                      <span className="text-sm text-gray-900 flex-1 truncate">{t.subject}</span>
                      <StatusBadge name={t.status_name} color={t.status_color} size="sm" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {open && query.length >= 2 && (
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      )}
    </div>
  );
}
