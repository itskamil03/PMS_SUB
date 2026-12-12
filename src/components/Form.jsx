'use client';
import { Box, TextField, Typography } from '@mui/material';
import { neutral } from '@/theme/tokens';

/** Label above the field, error below. `errors` is the server's { field: [msg] }. */
export function Field({ label, name, value, onChange, errors, required, helper, type = 'text', multiline, rows, select, children, slotProps, ...rest }) {
  const err = errors?.[name];
  const msg = Array.isArray(err) ? err[0] : err;
  return (
    <Box>
      <Typography component="label" htmlFor={`f-${name}`} sx={{ display: 'block', fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>
        {label}{required && <Box component="span" sx={{ color: 'error.main' }}> *</Box>}
      </Typography>
      <TextField id={`f-${name}`} name={name} type={type} size="small" fullWidth value={value ?? ''} onChange={(e) => onChange(name, e.target.value)} error={Boolean(msg)} helperText={msg || helper} multiline={multiline} minRows={rows} select={select} slotProps={slotProps} {...rest}>
        {children}
      </TextField>
    </Box>
  );
}

export function Grid({ cols = 2, children, sx }) {
  return <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: `repeat(${cols}, minmax(0, 1fr))` }, ...sx }}>{children}</Box>;
}
