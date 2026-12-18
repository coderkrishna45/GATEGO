import GenerateForm from '../components/GenerateForm';

export default function HomePage() {
  return (
    <main className="wrap">
      <section className="hero practice-hero">
        <h1>Practice GATE questions by topic</h1>
        <p className="lede">
          Choose a subject and build a timed test from the question bank.
        </p>
      </section>
      <GenerateForm />
    </main>
  );
}
