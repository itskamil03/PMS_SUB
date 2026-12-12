'use client';
import { useState } from 'react';
import { Box, IconButton, ListItemIcon, Menu, MenuItem, Tooltip } from '@mui/material';
import { Download, Eye, MoreVertical } from 'lucide-react';
import { neutral } from '@/theme/tokens';

/** Eye / download / three-dot menu used at the end of invoice and payment rows. Each handler is optional. */
export function RowActions({ onView, onDownload, downloadLabel = 'Download', items = [] }) {
  const [anchor, setAnchor] = useState(null);
  const stop = (fn) => (e) => { e.stopPropagation(); fn?.(e); };
  const visible = items.filter(Boolean);
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }} onClick={(e) => e.stopPropagation()}>
      {onView && <Tooltip title="View details"><IconButton size="small" aria-label="View details" onClick={stop(onView)}><Eye size={16} color={neutral[700]} /></IconButton></Tooltip>}
      {onDownload && <Tooltip title={downloadLabel}><IconButton size="small" aria-label={downloadLabel} onClick={stop(onDownload)}><Download size={16} color={neutral[700]} /></IconButton></Tooltip>}
      {visible.length > 0 && (
        <>
          <IconButton size="small" aria-label="More actions" onClick={stop((e) => setAnchor(e.currentTarget))}><MoreVertical size={16} color={neutral[700]} /></IconButton>
          <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
            {visible.map((it) => <MenuItem key={it.label} onClick={stop(() => { setAnchor(null); it.onClick(); })}>{it.icon && <ListItemIcon>{it.icon}</ListItemIcon>}{it.label}</MenuItem>)}
          </Menu>
        </>
      )}
    </Box>
  );
}
