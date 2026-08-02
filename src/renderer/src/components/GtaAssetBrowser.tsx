import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { GtaModelDefinition } from '@sanmap/shared';
import { useSettingsStore } from '../store/useSettingsStore';
import { useProjectStore } from '../store/useProjectStore';
import { useConsoleStore } from '../store/useConsoleStore';
import { thumbnailQueue, ThumbnailCache } from '../utils/thumbnail-generator';
import { Search, Star, Package, AlertCircle, RefreshCw, ArrowUpDown } from 'lucide-react';

export const GtaAssetBrowser: React.FC = () => {
  const { gtaFolderInfo, settings, updateSettings } = useSettingsStore();
  const { addObject } = useProjectStore();
  const { addLog } = useConsoleStore();

  const [query, setQuery] = useState('');
  const [dffOnly, setDffOnly] = useState(false);
  const [txdOnly, setTxdOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'id_asc' | 'id_desc' | 'name_asc' | 'name_desc'>('id_asc');

  const [models, setModels] = useState<GtaModelDefinition[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [recentModels, setRecentModels] = useState<GtaModelDefinition[]>([]);
  const [thumbnailsMap, setThumbnailsMap] = useState<Record<number, string>>({});
  const [loadingIds, setLoadingIds] = useState<Set<number>>(new Set());
  const [, startTransition] = useTransition();

  const PAGE_SIZE = 24;
  const favorites = useMemo(
    () => new Set(settings.favoriteModelIds ?? []),
    [settings.favoriteModelIds]
  );

  const searchModels = async (searchQuery: string, pageNum = 0) => {
    if (!window.sanMapApi) return;
    try {
      const res = await window.sanMapApi.invoke('gta:searchModels', {
        query: searchQuery,
        limit: PAGE_SIZE,
        offset: pageNum * PAGE_SIZE
      });
      setModels(res.models);
      setTotalCount(res.total);
    } catch (err) {
      console.error('Failed to search models:', err);
    }
  };

  useEffect(() => {
    if (gtaFolderInfo?.isValid) {
      searchModels(query, page);
    }
  }, [gtaFolderInfo, page, query]);

  const handleSearchChange = (val: string) => {
    setQuery(val);
    setPage(0);
    startTransition(() => {
      searchModels(val, 0);
    });
  };

  const loadThumbnail = async (model: GtaModelDefinition) => {
    const id = model.modelId;
    if (thumbnailsMap[id] || loadingIds.has(id)) return;

    if (ThumbnailCache.has(id)) {
      setThumbnailsMap((prev) => ({ ...prev, [id]: ThumbnailCache.get(id)! }));
      return;
    }

    setLoadingIds((prev) => new Set(prev).add(id));

    try {
      const res = await window.sanMapApi.invoke('gta:loadDffModel', { modelId: id });
      if (res.success && res.clumpData) {
        thumbnailQueue.enqueue(id, res.clumpData, res.textures ?? [], (modelId, dataUrl) => {
          if (dataUrl) {
            setThumbnailsMap((prev) => ({ ...prev, [modelId]: dataUrl }));
          }
          setLoadingIds((prev) => {
            const next = new Set(prev);
            next.delete(modelId);
            return next;
          });
        });
      } else {
        setLoadingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    } catch (err) {
      console.error(`Failed to load DFF model ${id}:`, err);
      setLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleSelectModel = (model: GtaModelDefinition) => {
    addObject('gta_model', model.modelId);
    addLog(`Spawned object "${model.modelName}" (ID: ${model.modelId})`, 'info');

    setRecentModels((prev) => {
      const filtered = prev.filter((m) => m.modelId !== model.modelId);
      return [model, ...filtered].slice(0, 10);
    });
  };

  const toggleFavorite = (modelId: number) => {
    const next = new Set(favorites);
    if (next.has(modelId)) next.delete(modelId);
    else next.add(modelId);
    void updateSettings({ favoriteModelIds: [...next].sort((a, b) => a - b) });
  };

  // Filter & Sort Logic
  const filteredModels = models.filter((m) => {
    if (dffOnly && !m.resources?.dffFound) return false;
    if (txdOnly && !m.resources?.txdFound) return false;
    if (favOnly && !favorites.has(m.modelId)) return false;
    return true;
  });

  const sortedModels = [...filteredModels].sort((a, b) => {
    if (sortBy === 'id_asc') return a.modelId - b.modelId;
    if (sortBy === 'id_desc') return b.modelId - a.modelId;
    if (sortBy === 'name_asc') return a.modelName.localeCompare(b.modelName);
    if (sortBy === 'name_desc') return b.modelName.localeCompare(a.modelName);
    return 0;
  });

  if (!gtaFolderInfo || !gtaFolderInfo.isValid) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          color: 'var(--text-dim)',
          fontSize: '12px',
          textAlign: 'center',
          gap: '8px'
        }}
      >
        <AlertCircle size={28} style={{ opacity: 0.5 }} />
        <div>
          Please select a valid GTA San Andreas directory in the top menu to browse 3D models.
        </div>
      </div>
    );
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '8px' }}>
      {/* Search & Toolbar Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: '220px' }}
        >
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search by Model ID (e.g. 1337), Name (sw_house), or TXD..."
            value={query}
            onChange={(e) => handleSearchChange(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px' }}>
          <button
            onClick={() => setDffOnly(!dffOnly)}
            className={dffOnly ? 'btn-primary' : ''}
            style={{ padding: '3px 8px' }}
          >
            DFF Found
          </button>
          <button
            onClick={() => setTxdOnly(!txdOnly)}
            className={txdOnly ? 'btn-primary' : ''}
            style={{ padding: '3px 8px' }}
          >
            TXD Found
          </button>
          <button
            onClick={() => setFavOnly(!favOnly)}
            className={favOnly ? 'btn-primary' : ''}
            style={{ padding: '3px 8px' }}
          >
            <Star size={12} /> Favs ({favorites.size})
          </button>

          {/* Sort Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}>
            <ArrowUpDown size={12} color="var(--text-muted)" />
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'id_asc' | 'id_desc' | 'name_asc' | 'name_desc')
              }
              style={{ fontSize: '11px', padding: '2px 4px' }}
            >
              <option value="id_asc">ID (1-9)</option>
              <option value="id_desc">ID (9-1)</option>
              <option value="name_asc">Name (A-Z)</option>
              <option value="name_desc">Name (Z-A)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Grid Container */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          border: '1px solid var(--border-color)',
          borderRadius: '4px',
          padding: '8px'
        }}
      >
        {sortedModels.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
            {query ? `No models found matching "${query}"` : 'Indexing models...'}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
              gap: '8px'
            }}
          >
            {sortedModels.map((model) => {
              const isFav = favorites.has(model.modelId);
              const thumbUrl = thumbnailsMap[model.modelId];
              const isLoading = loadingIds.has(model.modelId);

              // Trigger offscreen thumbnail load on render
              if (!thumbUrl && !isLoading && model.resources?.dffFound) {
                loadThumbnail(model);
              }

              return (
                <div
                  key={model.modelId}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      'application/json',
                      JSON.stringify({ type: 'gta_model', modelId: model.modelId })
                    );
                  }}
                  onClick={() => handleSelectModel(model)}
                  style={{
                    background: 'var(--bg-panel)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '6px',
                    padding: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    cursor: 'grab',
                    position: 'relative'
                  }}
                  className="card-hover"
                >
                  {/* Thumbnail Image Box */}
                  <div
                    style={{
                      height: '75px',
                      background: '#0e0e11',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden'
                    }}
                  >
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={model.modelName}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '4px',
                          color: 'var(--text-dim)',
                          fontSize: '10px'
                        }}
                      >
                        <Package size={18} style={{ opacity: 0.4 }} />
                        {isLoading ? (
                          <RefreshCw size={12} className="spin" />
                        ) : (
                          'ID ' + model.modelId
                        )}
                      </div>
                    )}
                  </div>

                  {/* Metadata */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                      fontSize: '10px'
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        color: 'var(--text-main)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {model.modelName}
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      ID: {model.modelId} • TXD: {model.txdName}
                    </div>
                  </div>

                  {/* Favorite Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(model.modelId);
                    }}
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      background: 'rgba(0,0,0,0.6)',
                      border: 'none',
                      borderRadius: '50%',
                      padding: '3px',
                      color: isFav ? 'var(--accent-amber)' : 'var(--text-dim)'
                    }}
                  >
                    <Star size={12} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: 'var(--text-muted)'
        }}
      >
        <div>
          Showing {sortedModels.length > 0 ? page * PAGE_SIZE + 1 : 0} -{' '}
          {Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount} models
          {recentModels.length > 0 && ` • ${recentModels.length} recently used`}
        </div>

        {totalPages > 1 && (
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
              style={{ padding: '2px 6px' }}
            >
              Prev
            </button>
            <span style={{ padding: '2px 6px' }}>
              {page + 1} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
              style={{ padding: '2px 6px' }}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
