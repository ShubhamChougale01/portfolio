import { useMemo, useRef, useState } from 'react';
import { PROJECTS, projectImage, type Project } from './content';

const ALL = 'Everything';
const CATEGORIES = [ALL, ...new Set(PROJECTS.map((p) => p.category))];

/** Every project as one big list, with its picture trailing the cursor. */
const WorkIndex = ({ onOpen }: { onOpen: (project: Project) => void }) => {
  const [category, setCategory] = useState(ALL);
  const [hovered, setHovered] = useState<Project | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const shown = useMemo(
    () => PROJECTS.filter((p) => category === ALL || p.category === category),
    [category]
  );
  const image = hovered && projectImage(hovered);

  const follow = (event: React.PointerEvent) => {
    const node = previewRef.current;
    if (!node) return;
    const x = Math.min(event.clientX + 28, window.innerWidth - node.offsetWidth - 16);
    const y = Math.min(event.clientY - 90, window.innerHeight - node.offsetHeight - 16);
    node.style.translate = `${x}px ${Math.max(y, 80)}px`;
  };

  return (
    <>
      <div className="site-filters" role="group" aria-label="Filter projects">
        {CATEGORIES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === category}
            onClick={() => {
              setCategory(name);
              setHovered(null);
            }}
          >
            {name === 'AI Project' ? 'AI' : name}
          </button>
        ))}
      </div>

      <ul className="site-list" onPointerMove={follow} onPointerLeave={() => setHovered(null)}>
        {shown.map((project) => (
          <li key={project.title}>
            <button
              type="button"
              onClick={() => onOpen(project)}
              onPointerEnter={() => setHovered(project)}
            >
              <span className="site-list-title">{project.title}</span>
              <span className="site-list-note">{project.client ?? project.tech.slice(0, 3).join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>

      <div ref={previewRef} className="site-preview" data-on={Boolean(image)} aria-hidden="true">
        {image && <img src={image} alt="" />}
      </div>
    </>
  );
};

export default WorkIndex;
