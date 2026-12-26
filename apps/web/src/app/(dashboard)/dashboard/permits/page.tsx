import { ParticipantPermitWorkspace } from '@/modules/operations/participant-permits/participant-permit-workspace';

export default function PermitsPage() {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-wide text-brand-700">Operasional</p>
        <h1 className="mt-1 font-editorial text-3xl text-ink">Permits</h1>
      </header>
      <ParticipantPermitWorkspace />
    </div>
  );
}
