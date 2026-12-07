// src/components/Experience.jsx
import React from 'react';
import Section from './Section';
import { EXPERIENCE } from '../constants';
import { motion } from 'framer-motion';

const ExperienceItem = ({ role, company, logoUrl, accent, period, description, client, index }) => {
    const resolvedLogo = logoUrl && !/^https?:/i.test(logoUrl) ? `${import.meta.env.BASE_URL}${logoUrl}` : logoUrl;
    return (
        <motion.div
            className="relative pl-8 sm:pl-12 py-6 group"
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: index * 0.2 }}
        >
            <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-secondary group-hover:bg-accent transition-colors duration-300"></div>
            <div className="absolute left-[-6px] top-8 w-4 h-4 rounded-full bg-secondary border-2 border-primary group-hover:bg-accent transition-colors duration-300 shadow-[0_0_10px_rgb(var(--c-accent)/0.5)]"></div>

            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                    {resolvedLogo ? (
                        <img src={resolvedLogo} alt={`${company} logo`} className="w-11 h-11 rounded-lg object-contain bg-elevated/[0.06] p-1 border border-secondary" />
                    ) : (
                        <div className={`w-11 h-11 rounded-lg bg-gradient-to-br ${accent || 'from-accent to-accent2'} flex items-center justify-center text-primary text-lg font-extrabold shadow-md`}>
                            {company[0]}
                        </div>
                    )}
                    <h3 className="text-xl font-bold text-light-gray group-hover:text-accent transition-colors leading-tight">
                        {role} <span className="text-accent">@ {company}</span>
                    </h3>
                </div>
                <span className="text-sm font-mono text-medium-gray bg-secondary/30 px-2 py-1 rounded inline-block self-start sm:self-center shrink-0">
                    {period}
                </span>
            </div>

            {client && (
                <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-medium-gray">
                    <span className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Client</span>
                    {/* The logo is white, so it sits on a dark chip in both themes. */}
                    <img
                        src={`${import.meta.env.BASE_URL}${client.logoUrl}`}
                        alt=""
                        className="h-7 w-auto max-w-[100px] rounded bg-[#0a0908] object-contain px-1.5 py-1"
                    />
                    <a
                        href={client.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center font-semibold text-light-gray underline decoration-accent/50 underline-offset-4 hover:text-accent"
                    >
                        {client.name}
                        <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    <span>· {client.project}</span>
                </p>
            )}

            <ul className="list-disc list-outside ml-5 space-y-2 text-medium-gray">
                {description.map((point, i) => (
                    <li key={i} className="pl-2 hover:text-light-gray transition-colors duration-200">
                        {point}
                    </li>
                ))}
            </ul>
        </motion.div>
    );
};

const Experience = () => {
    return (
        <Section
            id="experience"
            title="Work Experience"
            eyebrow="Where I have worked"
            intro="Building and releasing software that real teams depend on, from the interface down to the deployment."
        >
            <div className="max-w-4xl mx-auto">
                <div className="space-y-2">
                    {EXPERIENCE.map((exp, index) => (
                        <ExperienceItem
                            key={index}
                            {...exp}
                            index={index}
                        />
                    ))}
                </div>
            </div>
        </Section>
    );
};

export default Experience;
