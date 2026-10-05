import './globals.css';
import Header from '../components/Header';

export const metadata = {
  title: 'GATEGO',
  description: 'Practice GATE previous-year questions by topic',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
      </body>
    </html>
  );
}
