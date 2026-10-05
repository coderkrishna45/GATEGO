import GenerateForm from '../components/GenerateForm';

export default function HomePage() {
  return (
    <main className="wrap">
      <section className="hero">
        <p className="kicker">GATE PYQ practice</p>
        <h1>Pick a topic. Get the questions. Take the test.</h1>
        <p className="lede">
          Choose a subject, then narrow it by chapter and topic. GATEGO builds the test from published questions in that slice.
        </p>
      </section>
      <GenerateForm />
    </main>
  );
}
