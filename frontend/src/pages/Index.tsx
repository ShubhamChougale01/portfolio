import { useCallback, useEffect, useRef, useState } from 'react';
import Header from '../components/Header';
import Hero from '../components/Hero';
import About from '../components/About';
import Projects from '../components/Projects';
import Skills from '../components/Skills';
import Contact from '../components/Contact';
import Footer from '../components/Footer';
import AIChatbot from '../components/AIChatbot';
import { setSound } from '../lib/soundtrack';
import { useThemeColor } from '../site/use-theme-color';
import SignalIntro, { shouldShowIntro } from '../components/SignalIntro';

const Index = () => {
  const contentRef = useRef<HTMLDivElement>(null);
  useThemeColor('#020817');
  const [showIntro, setShowIntro] = useState(shouldShowIntro);
  // This version has no sound control, so the music leaves with the intro.
  const closeIntro = useCallback(() => {
    setShowIntro(false);
    setSound(false, 5);
  }, []);

  // Keep keyboard and screen-reader focus on the intro while it covers the page.
  useEffect(() => {
    contentRef.current?.toggleAttribute('inert', showIntro);
  }, [showIntro]);

  return (
    <>
      {showIntro && <SignalIntro onDone={closeIntro} />}
      <div ref={contentRef} className="min-h-screen bg-background text-foreground">
        <Header />
        <Hero />
        <About />
        <Projects />
        <Skills />
        <Contact />
        <Footer />
        <AIChatbot />
      </div>
    </>
  );
};

export default Index;
