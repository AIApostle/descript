import { useState } from 'react';
import { useTheme } from '../../context/ThemeContext';

const screens = [
  {
    id: 'overview',
    label: 'Overview',
    lightImage: '/images/product/overview.png',
    darkImage: '/images/product/overview-dark.png',
    alt: 'Descript developer console overview with agent, network, key, and quick-start sections.',
    caption: 'An example workspace overview for identity operations.',
  },
  {
    id: 'registration',
    label: 'Agent registration',
    lightImage: '/images/product/register-agent.png',
    darkImage: '/images/product/register-agent-dark.png',
    alt: 'Descript agent registration form with Network, agent type, and capability fields.',
    caption: 'Register an agent by name, Network, and declared capabilities.',
  },
];

export default function ConsolePreview() {
  const [activeScreen, setActiveScreen] = useState(screens[0]);
  const { isDarkMode } = useTheme();
  const image = isDarkMode ? activeScreen.darkImage : activeScreen.lightImage;

  return (
    <div className="console-preview" data-reveal>
      <div className="console-preview-header">
        <span>Developer console</span>
        <span>Example workspace</span>
      </div>
      <div className="console-preview-controls" role="group" aria-label="Console screenshots">
        {screens.map((screen) => (
          <button
            key={screen.id}
            type="button"
            className={activeScreen.id === screen.id ? 'console-preview-control console-preview-control-active' : 'console-preview-control'}
            aria-pressed={activeScreen.id === screen.id}
            onClick={() => setActiveScreen(screen)}
          >
            {screen.label}
          </button>
        ))}
      </div>
      <figure className="console-preview-figure">
        <div className="console-preview-image">
          <img
            key={image}
            src={image}
            alt={activeScreen.alt}
            width="1018"
            height="768"
            loading="lazy"
            decoding="async"
          />
        </div>
        <figcaption>{activeScreen.caption}</figcaption>
      </figure>
    </div>
  );
}
