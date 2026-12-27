import { PageHeading } from '../components/Desk';
import GenerateForm from '../components/GenerateForm';

export default function HomePage() {
  return (
    <main className="wrap stack">
      <PageHeading index={2} subtitle="Choose a format and preview the marks and timing before you start.">
        Mock tests
      </PageHeading>
      <GenerateForm />
    </main>
  );
}
