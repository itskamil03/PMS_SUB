'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Box, Drawer, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { neutral } from '@/theme/tokens';
import { useAlertCount } from '@/hooks/useAlertCount';

/** Fixed frame: sidebar + top bar never move; only the content area scrolls. */
export default function AppShell({ children }) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const alertCount = useAlertCount();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => { try { setCollapsed(localStorage.getItem('pms.sidebar.collapsed') === '1'); } catch { /* storage unavailable */ } }, []);
  const toggleNav = () => {
    if (!isDesktop) { setMobileOpen((o) => !o); return; }
    setCollapsed((c) => { const n = !c; try { localStorage.setItem('pms.sidebar.collapsed', n ? '1' : '0'); } catch { /* ignore */ } return n; });
  };

  return (
    <Box sx={{ position: 'fixed', inset: 0, display: 'flex', overflow: 'hidden', bgcolor: neutral[25] }}>
      {isDesktop ? (
        !collapsed && <Box sx={{ flexShrink: 0, height: '100%' }}><Sidebar alertCount={alertCount} /></Box>
      ) : (
        <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} slotProps={{ paper: { sx: { border: 0 } } }}>
          <Sidebar alertCount={alertCount} onNavigate={() => setMobileOpen(false)} />
        </Drawer>
      )}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        <Topbar alertCount={alertCount} onToggleNav={toggleNav} />
        <Box component="main" id="main-content" sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', p: { xs: 2, md: 3 } }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
