import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GtaTextureReference } from '@sanmap/shared';
import { useSettingsStore } from '../store/useSettingsStore';
import { Search, Star, Image as ImageIcon, AlertCircle, RefreshCw } from 'lucide-react';

// Bounded LRU Cache for decoded DataURLs (max 100 entries)
class TexturePreviewCache {
  private static MAX_ENTRIES = 100;
  private static cache = new Map<string, string>(); // key -> DataURL

  public static get(key: string): string | undefined {
    if (!this.cache.has(key)) return undefined;
    const val = this.cache.get(key)!;
    // Refresh LRU order
    this.cache.delete(key);
    this.cache.set(key, val);
    return val;
  }

  public static set(key: string, dataUrl: string): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.MAX_ENTRIES) {
      // Evict oldest entry (first key in map)
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, dataUrl);
  }
}

// Convert RGBA32 Uint8ClampedArray to PNG DataURL via HTML Canvas
function convertRgbaToDataUrl(rgba: number[], width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(width, height);
  imgData.data.set(new Uint8ClampedArray(rgba));
  ctx.putImageData(imgData, 0, 0);

  return canvas.toDataURL('image/png');
}

export const TextureBrowser: React.FC = () => {
  const { gtaFolderInfo, settings, updateSettings } = useSettingsStore();

  const [query, setQuery] = useState('');
  const [modelIdFilter, setModelIdFilter] = useState<string>('');
  const [textures, setTextures] = useState<GtaTextureReference[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [recentTextures, setRecentTextures] = useState<GtaTextureReference[]>([]);
  const [previewsMap, setPreviewsMap] = useState<Record<string, string>>({});
  const [loadingKeys, setLoadingKeys] = useState<Set<string>>(new Set());
  const [isSearching, setIsSearching] = useState(false);
  const latestSearchId = useRef(0);

  const PAGE_SIZE = 24;
  const favorites = useMemo(
    () => new Set(settings.favoriteTextureKeys ?? []),
    [settings.favoriteTextureKeys]
  );

  const searchTextures = useCallback(
    async (searchQuery: string, modelIdNum?: number, pageNum = 0) => {
      if (!window.sanMapApi) return;

      const searchId = ++latestSearchId.current;
      setIsSearching(true);
      setTextures([]);
      setTotalCount(0);

      try {
        const res = await window.sanMapApi.invoke('gta:searchTextures', {
          query: searchQuery,
          sourceModelId: modelIdNum,
          limit: PAGE_SIZE,
          offset: pageNum * PAGE_SIZE
        });
        if (searchId !== latestSearchId.current) return;

        setTextures(res.textures);
        setTotalCount(res.total);
      } catch (err) {
        if (searchId === latestSearchId.current) {
          console.error('Failed to search textures:', err);
        }
      } finally {
        if (searchId === latestSearchId.current) {
          setIsSearching(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (gtaFolderInfo?.isValid) {
      const parsedModelId = modelIdFilter ? parseInt(modelIdFilter, 10) : undefined;
      searchTextures(query, parsedModelId, page);
    }
  }, [gtaFolderInfo, modelIdFilter, page, query, searchTextures]);

  const handleSearchChange = (val: string) => {
    setQuery(val);
    setPage(0);
  };

  const handleModelIdFilterChange = (val: string) => {
    setModelIdFilter(val);
    setPage(0);
  };

  // Lazy load texture preview thumbnail on demand
  const loadThumbnail = async (txdName: string, textureName: string) => {
    const key = `${txdName}:${textureName}`;
    if (previewsMap[key] || loadingKeys.has(key)) return;

    // Check LRU Cache first
    const cachedDataUrl = TexturePreviewCache.get(key);
    if (cachedDataUrl) {
      setPreviewsMap((prev) => ({ ...prev, [key]: cachedDataUrl }));
      return;
    }

    setLoadingKeys((prev) => new Set(prev).add(key));

    try {
      const res = await window.sanMapApi.invoke('gta:loadTexturePreview', {
        txdName,
        textureName
      });

      if (res.success && res.rgbaPixels && res.width > 0 && res.height > 0) {
        const dataUrl = convertRgbaToDataUrl(res.rgbaPixels, res.width, res.height);
        TexturePreviewCache.set(key, dataUrl);
        setPreviewsMap((prev) => ({ ...prev, [key]: dataUrl }));
      }
    } catch (err) {
      console.error('Failed to load texture thumbnail:', err);
    } finally {
      setLoadingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const toggleFavorite = (tex: GtaTextureReference) => {
    const key = `${tex.txdName}:${tex.textureName}`;
    const next = new Set(favorites);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    void updateSettings({ favoriteTextureKeys: [...next].sort() });
  };

  const handleSelectTexture = (tex: GtaTextureReference) => {
    setRecentTextures((prev) => {
      const filtered = prev.filter(
        (t) => `${t.txdName}:${t.textureName}` !== `${tex.txdName}:${tex.textureName}`
      );
      return [tex, ...filtered].slice(0, 10);
    });
  };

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
          Please select a valid GTA San Andreas directory in the top menu to browse textures.
        </div>
      </div>
    );
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '8px' }}>
      {/* Search Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1 }}>
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Search textures by TXD (e.g. sw_house), Model Name, or Texture Name..."
            value={query}
            onChange={(e) => handleSearchChange(e.target.value)}
            style={{ flex: 1 }}
          />
        </div>

        <input
          type="number"
          placeholder="Model ID"
          value={modelIdFilter}
          onChange={(e) => handleModelIdFilterChange(e.target.value)}
          style={{ width: '90px', fontFamily: 'var(--font-mono)' }}
        />
      </div>

      {/* Main Content: Grid View of Texture Cards */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          border: '1px solid var(--border-color)',
          borderRadius: '4px',
          padding: '8px'
        }}
      >
        {isSearching ? (
          <div
            style={{
              padding: '24px',
              textAlign: 'center',
              color: 'var(--text-dim)'
            }}
          >
            <RefreshCw size={16} className="spin" /> Indexing and searching real TXD textures...
          </div>
        ) : textures.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
            {query || modelIdFilter
              ? `No textures found matching criteria`
              : 'Search or index textures...'}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: '8px'
            }}
          >
            {textures.map((tex) => {
              const key = `${tex.txdName}:${tex.textureName}`;
              const isFav = favorites.has(key);
              const previewUrl = previewsMap[key];
              const isLoading = loadingKeys.has(key);

              // Trigger thumbnail load on render
              if (!previewUrl && !isLoading) {
                loadThumbnail(tex.txdName, tex.textureName);
              }

              return (
                <div
                  key={`${tex.txdName}-${tex.sourceModelId}-${tex.textureName}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'copy';
                    e.dataTransfer.setData(
                      'application/json',
                      JSON.stringify({
                        type: 'gta_texture',
                        txdName: tex.txdName,
                        textureName: tex.textureName,
                        sourceModelId: tex.sourceModelId
                      })
                    );
                  }}
                  onClick={() => handleSelectTexture(tex)}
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
                  {/* Thumbnail Container */}
                  <div
                    style={{
                      height: '80px',
                      background: '#0a0a0c',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden'
                    }}
                  >
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={tex.textureName}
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
                        <ImageIcon size={18} style={{ opacity: 0.4 }} />
                        {isLoading ? <RefreshCw size={12} className="spin" /> : 'Load Preview'}
                      </div>
                    )}
                  </div>

                  {/* Card Metadata Details */}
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
                      {tex.textureName}
                    </div>
                    <div
                      style={{
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                      title={tex.txdName + '.txd'}
                    >
                      {tex.txdName}.txd · ID {tex.sourceModelId ?? 'N/A'}
                    </div>
                  </div>

                  {/* Favorite Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(tex);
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

      {/* Pagination & Footer */}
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
          {isSearching ? (
            'Searching textures...'
          ) : (
            <>
              Showing {textures.length > 0 ? page * PAGE_SIZE + 1 : 0} -{' '}
              {Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount} textures
              {recentTextures.length > 0 && ` • ${recentTextures.length} recently used`}
            </>
          )}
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
