import GenerateForm from '../components/GenerateForm';

export default function HomePage() {
  return (
    <main className="wrap">
      <section className="hero">
        <h1>Mock tests</h1>
        <p className="lede">
          Check the marks and timing before you start.
        </p>
      </section>
      <GenerateForm />
    </main>
  );
}
