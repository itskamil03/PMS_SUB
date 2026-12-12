'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Box, ButtonBase, Typography } from '@mui/material';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { NAV, isActive } from '@/config/nav';
import { useAuth } from '@/contexts/AuthContext';
import { layout, sidebar } from '@/theme/tokens';

const rowSx = (active) => ({
  width: '100%', minHeight: 42, display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '12px', px: '12px', borderRadius: '8px', textAlign: 'left',
  fontSize: 13.5, fontWeight: active ? 600 : 500, color: active ? '#fff' : sidebar.text,
  bgcolor: active ? '#1557D6' : 'transparent', boxShadow: active ? '0 4px 10px rgba(21,87,214,0.35)' : 'none',
  '& svg': { flexShrink: 0, color: active ? '#fff' : sidebar.muted },
  '&:hover': { bgcolor: active ? '#1557D6' : sidebar.hover, color: '#fff' },
});
const subSx = (active) => ({
  width: '100%', minHeight: 36, display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '12px', px: '12px', borderRadius: '8px', textAlign: 'left',
  fontSize: 13, fontWeight: active ? 600 : 400, color: active ? '#fff' : sidebar.text,
  bgcolor: active ? '#1557D6' : 'transparent',
  '&:hover': { bgcolor: active ? '#1557D6' : sidebar.hover, color: '#fff' },
});
const dot = (active) => <Box component="span" sx={{ width: 19, display: 'flex', justifyContent: 'center', flexShrink: 0 }}><Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: active ? '#fff' : sidebar.muted }} /></Box>;

export default function Sidebar({ onNavigate, alertCount = 0 }) {
  const pathname = usePathname();
  const status = useSearchParams().get('status') || '';
  const { can } = useAuth();
  const scrollRef = useRef(null);
  const [open, setOpen] = useState({});

  const groups = useMemo(() => NAV.map((g) => ({ ...g, children: g.children?.filter((c) => !c.action || can(g.module, c.action)).map((c) => (c.children ? { ...c, children: c.children.filter((x) => !x.action || can(g.module, x.action)) } : c)) }))
    .filter((g) => !g.module || can(g.module, 'view')), [can]);
  const groupActive = (g) => (g.children ? g.children.some((c) => groupActive(c)) : isActive(g, pathname, status));
  const keyOf = (g) => g.id || g.label;
  const isOpen = (g) => (keyOf(g) in open ? open[keyOf(g)] : groupActive(g));

  useEffect(() => { scrollRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' }); }, [pathname, status]);

  return (
    <Box component="nav" aria-label="Main navigation" sx={{ height: '100%', display: 'flex', flexDirection: 'column', width: layout.sidebarWidth, overflow: 'hidden', background: `linear-gradient(180deg, ${sidebar.from} 0%, #0A2A6B 55%, #06173F 100%)` }}>
      <Box component={Link} href="/" onClick={onNavigate} aria-label="Go to dashboard" sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1.5, px: 2, pt: 2.5, pb: 2, textDecoration: 'none' }}>
        <Box sx={{ width: 46, height: 46, borderRadius: '12px', bgcolor: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0, overflow: 'hidden' }}>
          <img src="/collapsedlogo.jpeg" alt="" style={{ width: 38, height: 38, objectFit: 'contain' }} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ color: '#fff', fontWeight: 600, fontSize: 15, lineHeight: 1.2 }}>Venturing Digitally</Typography>
          <Typography sx={{ color: sidebar.muted, fontSize: 12, lineHeight: 1.4 }}>Project Management SaaS</Typography>
          <Box sx={{ display: 'inline-block', mt: 0.5, px: 1.25, py: 0.125, borderRadius: 999, bgcolor: '#1557D6', color: '#fff', fontSize: 11.5, fontWeight: 500 }}>Subscription Panel</Box>
        </Box>
      </Box>

      <Box ref={scrollRef} sx={{
        flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', px: 1.5, py: 1,
        scrollbarWidth: 'thin', scrollbarColor: 'transparent transparent', '&:hover': { scrollbarColor: 'rgba(255,255,255,0.25) transparent' },
        '&::-webkit-scrollbar': { width: 6 }, '&::-webkit-scrollbar-thumb': { background: 'transparent', borderRadius: 3 }, '&:hover::-webkit-scrollbar-thumb': { background: 'rgba(255,255,255,0.25)' },
      }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {groups.map((g) => {
            const Icon = g.icon;
            const active = groupActive(g);
            if (!g.children) {
              return (
                <ButtonBase key={g.id} component={Link} href={g.path} onClick={onNavigate} aria-current={active ? 'page' : undefined} sx={rowSx(active)}>
                  <Icon size={19} strokeWidth={1.75} /><Box component="span" sx={{ flex: 1, textAlign: 'left', lineHeight: 1.25 }}>{g.label}</Box>
                  {g.badge && alertCount > 0 && <Box component="span" sx={{ flexShrink: 0, minWidth: 24, height: 22, px: 0.75, borderRadius: 999, bgcolor: '#EF4444', color: '#fff', fontSize: 12, fontWeight: 600, display: 'grid', placeItems: 'center' }}>{alertCount}</Box>}
                </ButtonBase>
              );
            }
            const expanded = isOpen(g);
            return (
              <Box key={g.id}>
                <ButtonBase onClick={() => setOpen((o) => ({ ...o, [keyOf(g)]: !expanded }))} aria-expanded={expanded} sx={rowSx(active && !expanded)}>
                  <Icon size={19} strokeWidth={1.75} /><Box component="span" sx={{ flex: 1, textAlign: 'left', lineHeight: 1.25 }}>{g.label}</Box>
                  {g.badge && alertCount > 0 && <Box component="span" sx={{ flexShrink: 0, minWidth: 24, height: 22, px: 0.75, borderRadius: 999, bgcolor: '#EF4444', color: '#fff', fontSize: 12, fontWeight: 600, display: 'grid', placeItems: 'center' }}>{alertCount}</Box>}
                  <Box sx={{ flexShrink: 0, display: 'flex', color: sidebar.muted }}>{expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</Box>
                </ButtonBase>
                {expanded && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, mt: 0.25, mb: 0.5 }}>
                    {g.children.map((c) => {
                      if (c.children) {
                        const ca = groupActive(c); const co = isOpen(c);
                        return (
                          <Box key={c.label}>
                            <ButtonBase onClick={() => setOpen((o) => ({ ...o, [keyOf(c)]: !co }))} aria-expanded={co} sx={subSx(ca && !co)}>
                              {dot(ca && !co)}<Box component="span" sx={{ flex: 1, textAlign: 'left', lineHeight: 1.25 }}>{c.label}</Box>
                              <Box sx={{ flexShrink: 0, display: 'flex', color: sidebar.muted }}>{co ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</Box>
                            </ButtonBase>
                            {co && c.children.map((x) => {
                              const xa = isActive(x, pathname, status);
                              return (
                                <ButtonBase key={x.label} component={Link} href={x.path} onClick={onNavigate} aria-current={xa ? 'page' : undefined} sx={{ ...subSx(xa), pl: '34px', fontSize: 12.5 }}>
                                  {dot(xa)}<Box component="span" sx={{ flex: 1, textAlign: 'left', lineHeight: 1.25 }}>{x.label}</Box>
                                </ButtonBase>
                              );
                            })}
                          </Box>
                        );
                      }
                      const a = isActive(c, pathname, status);
                      return (
                        <ButtonBase key={c.label} component={Link} href={c.status ? `${c.path}?status=${c.status}` : c.path} onClick={onNavigate} aria-current={a ? 'page' : undefined} sx={subSx(a)}>
                          {dot(a)}<Box component="span" sx={{ flex: 1, textAlign: 'left', lineHeight: 1.25 }}>{c.label}</Box>
                        </ButtonBase>
                      );
                    })}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>

      <Box sx={{ flexShrink: 0, m: 1.5, pt: 1.5, borderTop: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', gap: 1.25, px: 0.5 }}>
        <Box sx={{ width: 40, height: 40, borderRadius: '10px', bgcolor: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0, overflow: 'hidden' }}><img src="/collapsedlogo.jpeg" alt="" style={{ width: 34, height: 34, objectFit: 'contain' }} /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ color: '#fff', fontWeight: 500, fontSize: 12.5, lineHeight: 1.25 }}>Project Management Software</Typography>
          <Typography sx={{ color: sidebar.muted, fontSize: 11.5 }}>Subscription &amp; Licence Control</Typography>
        </Box>
      </Box>
    </Box>
  );
}
