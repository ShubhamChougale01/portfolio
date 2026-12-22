import { useRef } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { projectImage, projectLinks, type Project } from './content';

interface ProjectSheetProps {
  project: Project;
  onClose: () => void;
  /** Replaces the plain sentence listing what it was built with. */
  tech?: React.ReactNode;
}

const ProjectSheet = ({ project, onClose, tech }: ProjectSheetProps) => {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onClose);

  const image = projectImage(project);
  const links = projectLinks(project);
  const points = project.details
    .split('\n')
    .map((line) => line.replace(/^-\s*/, '').trim())
    .filter(Boolean);

  return (
    <div className="site-sheet-wrap" onClick={onClose}>
      <div
        ref={ref}
        className="site-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="site-sheet-close" onClick={onClose} aria-label="Close project">
          <X size={22} />
        </button>
        {image && <img src={image} alt="" />}
        <div className="site-sheet-body">
          <h2 id="sheet-title">{project.title}</h2>
          {project.client && <p className="site-sheet-client">{project.client}</p>}
          <p>{project.description}</p>
          <ul>
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          {tech ?? <p>Built with {project.tech.join(', ')}.</p>}
          {links.map((link) => (
            <a key={link.url} className="site-button" href={link.url} target="_blank" rel="noopener noreferrer">
              {link.label}
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ProjectSheet;
