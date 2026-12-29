import { Card, Empty, PageHeader } from '../components/ui.tsx'

/** Ambassador tools are planned but not specified yet (DEC-0041: "coming soon"). */
export default function ComingSoonPage() {
  return (
    <div className="page page--narrow">
      <PageHeader title="Ambassadors" description="Ambassadors use the web app with every user feature except opening a vendor account." />
      <Card>
        <Empty icon="sparkles" title="Ambassador tools are coming soon">
          Register ambassadors from Staff today. Their programme tools will appear here once they are specified and approved.
        </Empty>
      </Card>
    </div>
  )
}
