// src/components/Archive.jsx
// Practice clones live here as a plain table instead of in the main grid, so
// the grid leads with production work (Brittany Chiang's /archive pattern).
import React from 'react';
import { PROJECTS } from '../constants.jsx';

const linkCls =
  'inline-flex min-h-[44px] items-center px-2 text-accent underline underline-offset-4 hover:text-accent-hover';

export default function Archive() {
  const items = PROJECTS.filter((p) => p.archive);
  if (items.length === 0) return null;
  return (
    <div className="mt-16" role="group" aria-labelledby="archive-heading">
      <h3 id="archive-heading" className="text-sm uppercase tracking-[0.2em] text-accent font-bold">
        Archive <span className="text-medium-gray">({items.length})</span>
      </h3>
      <p className="text-medium-gray text-sm mt-1 mb-6">Practice clones, built to learn a specific skill.</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Archived practice projects</caption>
          <thead>
            <tr className="border-b border-line/15 text-xs uppercase tracking-wider text-medium-gray">
              <th scope="col" className="px-5 py-3 font-semibold">Project</th>
              <th scope="col" className="px-5 py-3 font-semibold hidden md:table-cell">Built with</th>
              <th scope="col" className="px-5 py-3 font-semibold">Links</th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.title} className="border-b border-line/10 last:border-0">
                <th scope="row" className="px-5 py-3 font-semibold text-light-gray">{p.title}</th>
                <td className="px-5 py-3 text-medium-gray hidden md:table-cell">{p.tags.slice(0, 4).join(' · ')}</td>
                <td className="px-3 py-1 whitespace-nowrap">
                  {p.liveUrl && (
                    <a href={p.liveUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>
                      {p.liveLabel || 'Live'}<span className="sr-only">: {p.title} (opens in a new tab)</span>
                    </a>
                  )}
                  {p.repoUrl && (
                    <a href={p.repoUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>
                      Code<span className="sr-only">: {p.title} (opens in a new tab)</span>
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
