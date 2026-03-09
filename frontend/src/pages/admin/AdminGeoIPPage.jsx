import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Globe, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Shield } from 'lucide-react';
import { geoipApi } from '../../api/geoip';
import { queryKeys } from '../../utils/queryKeys';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

function countryFlag(code) {
  return String.fromCodePoint(...[...code.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}

const PAGE_SIZE = 10;

function ContinentSection({ name, countries, toggleMut }) {
  const [open, setOpen] = useState(true);
  const [page, setPage] = useState(0);
  const allowedCount = countries.filter(c => c.is_allowed).length;
  const totalPages = Math.ceil(countries.length / PAGE_SIZE);
  const paged = countries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-750 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-900 dark:text-gray-100">{name}</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {allowedCount}/{countries.length} allowed
          </span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>

      {open && (
        <>
          <div className="divide-y divide-gray-100 dark:divide-gray-700">
            {paged.map(c => (
              <div
                key={c.country_code}
                className="flex items-center justify-between px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg leading-none">{countryFlag(c.country_code)}</span>
                  <span className="text-sm text-gray-900 dark:text-gray-100">{c.country_name}</span>
                  <span className="text-xs text-gray-400">{c.country_code}</span>
                </div>
                <button
                  onClick={() => toggleMut.mutate({ code: c.country_code, is_allowed: !c.is_allowed })}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${c.is_allowed ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${c.is_allowed ? 'translate-x-4' : 'translate-x-1'}`} />
                </button>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, countries.length)} of {countries.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage(p => p - 1)}
                  disabled={page === 0}
                  className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                </button>
                <span className="text-xs text-gray-600 dark:text-gray-300 min-w-[3rem] text-center">
                  {page + 1} / {totalPages}
                </span>
                <button
                  onClick={() => setPage(p => p + 1)}
                  disabled={page >= totalPages - 1}
                  className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function AdminGeoIPPage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.geoip.countries(),
    queryFn: geoipApi.list,
  });

  const toggleMut = useMutation({
    mutationFn: ({ code, is_allowed }) => geoipApi.toggle(code, is_allowed),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.geoip.all });
    },
    onError: (e) => toast.error(e.message),
  });

  const applyMut = useMutation({
    mutationFn: geoipApi.apply,
    onSuccess: (res) => {
      toast.success(`GeoIP config applied - ${res.allowed_countries} countries allowed`);
    },
    onError: (e) => toast.error(e.message),
  });

  const handleApply = useCallback(() => applyMut.mutate(), [applyMut]);

  useEffect(() => {
    window.addEventListener('geoip-apply', handleApply);
    return () => window.removeEventListener('geoip-apply', handleApply);
  }, [handleApply]);

  if (isLoading) return <PageLoader />;

  const continents = data?.continents || {};
  const continentOrder = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <Globe className="w-5 h-5 text-blue-500" />
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">GeoIP Country Blocking</h1>
        </div>
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-green-500" />
          <p className="text-sm text-gray-500 dark:text-gray-400">
            GeoIP Active &mdash; <span className="font-medium text-gray-700 dark:text-gray-300">{data?.allowed || 0} countries allowed</span> of {data?.total || 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {continentOrder.map(name => {
          const countries = continents[name];
          if (!countries || countries.length === 0) return null;
          return (
            <ContinentSection
              key={name}
              name={name}
              countries={countries}
              toggleMut={toggleMut}
            />
          );
        })}
      </div>
    </div>
  );
}
