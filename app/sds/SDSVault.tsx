'use client'

import { DocVault, type CategoryColors, type VaultDocument } from '@/app/components/DocVault'

const CATEGORY_COLORS: CategoryColors = {
  'Laminating Resins':       { bg: '#E8EFF8', icon: '#1D569E', border: '#C9DAF0' },
  'Gelcoats':                { bg: '#FEF3C7', icon: '#B45309', border: '#FDE68A' },
  'Tooling Gelcoats':        { bg: '#FCE7F3', icon: '#BE185D', border: '#FBCFE8' },
  'Tooling Resins & Cores':  { bg: '#EDE9FE', icon: '#6D28D9', border: '#DDD6FE' },
  'Putties & Fillers':       { bg: '#F3E8D2', icon: '#92400E', border: '#E7D2A6' },
  'Primers & Topcoats':      { bg: '#CCFBF1', icon: '#0F766E', border: '#99F6E4' },
  'Adhesives':               { bg: '#F5D0FE', icon: '#A21CAF', border: '#F0ABFC' },
  'Core Materials':          { bg: '#D1FAE5', icon: '#15803D', border: '#A7F3D0' },
  'Process Materials':       { bg: '#E6E8EB', icon: '#494B4D', border: '#D5D9DE' },
  'Additives & Promoters':   { bg: '#E0E7FF', icon: '#4338CA', border: '#C7D2FE' },
  'Pigments & Colorants':    { bg: '#FFE4E6', icon: '#BE123C', border: '#FECDD3' },
  'Solvents & Cleaners':     { bg: '#FFEDD5', icon: '#EA580C', border: '#FED7AA' },
  'Safety Equipment':        { bg: '#DCFCE7', icon: '#059669', border: '#BBF7D0' },
  'General':                 { bg: '#F1F2F4', icon: '#494B4D', border: '#E6E8EB' },
}

export default function SDSVault({ initialDocs }: { initialDocs: VaultDocument[] }) {
  return (
    <DocVault
      initialDocs={initialDocs}
      title="SDS Vault"
      apiBase="/api/sds"
      zipPrefix="sds-vault"
      categoryColors={CATEGORY_COLORS}
      emptyTitle="No SDS documents yet"
      emptyText="Ask an admin to upload safety data sheets."
    />
  )
}
