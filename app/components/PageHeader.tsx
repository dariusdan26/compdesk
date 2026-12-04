import { AppHeader } from './ui/AppHeader'

// Header for inner pages: brand, "/ Page title", and a back arrow to the dashboard.
export function PageHeader({ title }: { title: string }) {
  return <AppHeader title={title} backHref="/dashboard" />
}
