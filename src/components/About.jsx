// src/components/About.jsx
import React from 'react';
import Section from './Section';
import { motion } from 'framer-motion';
import CodeCard from './CodeCard';

const About = () => {
    return (
        <Section
            id="about"
            title="About Me"
            eyebrow="Who I am"
            intro="A full-stack engineer who ships production software end to end, and treats accessibility as a build requirement rather than a final pass."
        >
            <div className="grid md:grid-cols-5 gap-12 items-center">
                <motion.div
                    className="md:col-span-3 text-lg text-medium-gray space-y-6 leading-relaxed"
                    initial={{ opacity: 0, x: -30 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.6, delay: 0.2 }}
                >
                    <p>
                        I'm a <span className="text-accent font-semibold">Full Stack &amp; DevOps Engineer</span> with 3 years of experience building and shipping <span className="text-accent font-semibold">accessibility-first, production-scale</span> software end to end — frontend, backend APIs, databases, and cloud deployment. I work primarily with React, Node.js, and NestJS on PostgreSQL, plus AWS, Docker, and CI/CD.
                    </p>
                    <p>
                        I am passionate about crafting efficient, high-quality software solutions and am adept at analyzing and overcoming complex technical challenges.
                    </p>
                    <p>
                        A quick and enthusiastic learner, I am always eager to adapt to new technologies and contribute effectively to dynamic development teams, continuously growing as a software professional.
                    </p>

                    <div className="pt-2">
                        <p className="text-sm uppercase tracking-wider text-medium-gray mb-3">Languages I speak</p>
                        <div className="flex flex-wrap gap-2">
                            {[
                                { name: 'English', level: 'Professional' },
                                { name: 'Telugu', level: 'Native' },
                                { name: 'Hindi', level: 'Conversational' },
                            ].map((lang) => (
                                <span
                                    key={lang.name}
                                    className="inline-flex items-center gap-2 bg-secondary/50 border border-secondary text-light-gray text-sm px-3 py-1.5 rounded-full"
                                >
                                    <span className="font-semibold">{lang.name}</span>
                                    <span className="text-medium-gray text-xs">{lang.level}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                </motion.div>

                <motion.div
                    className="md:col-span-2 relative group w-full max-w-sm mx-auto"
                    style={{ transformOrigin: '50% -40px' }}
                    initial={{ opacity: 0, scale: 0.9, rotate: 8 }}
                    whileInView={{ opacity: 1, scale: 1, rotate: -3 }}
                    viewport={{ once: true }}
                    transition={{ type: 'spring', stiffness: 60, damping: 9, delay: 0.3 }}
                >
                    {/* Hanging frame: a cord from a pin above the photo. Decorative. */}
                    <span aria-hidden="true" className="absolute left-1/2 -top-10 h-10 w-px -translate-x-1/2 bg-gradient-to-b from-accent/80 to-medium-gray/40" />
                    <span aria-hidden="true" className="absolute left-1/2 -top-12 h-3 w-3 -translate-x-1/2 rounded-full bg-accent shadow-[0_0_14px_rgb(var(--c-accent)/0.8)]" />
                    <div className="absolute -inset-1 bg-gradient-to-r from-accent via-accent2 to-accent2 rounded-xl blur opacity-30 group-hover:opacity-100 transition duration-1000 group-hover:duration-200 animate-tilt"></div>
                    <div className="relative rounded-xl overflow-hidden glass p-2">
                        <img
                            src={`${import.meta.env.BASE_URL}me-about.webp`}
                            alt="Chaitanya Yelamasetty"
                            width="1000"
                            height="1250"
                            loading="lazy"
                            className="w-full h-auto rounded-lg object-cover transform transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-accent/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></div>
                    </div>
                </motion.div>
            </div>

            <CodeCard />
        </Section>
    );
};

export default About;
