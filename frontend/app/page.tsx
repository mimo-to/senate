import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { BrainCircuit, Vote, Layers } from 'lucide-react';

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden px-6 py-24 sm:py-32 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl dark:text-white">
            Better decisions with <span className="text-indigo-600 dark:text-indigo-400">Multi-Model</span> Consensus
          </h1>
          <p className="mt-6 text-lg leading-8 text-gray-600 dark:text-gray-300">
            Don't rely on a single AI. Use a council of diverse LLMs to reason independently, evaluate each other, and synthesize the perfect answer.
          </p>
          <div className="mt-10 flex items-center justify-center gap-x-6">
            <Link
              href="/signup"
              className="rounded-md bg-indigo-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Get Started
            </Link>
            <Link href="/login" className="text-sm font-semibold leading-6 text-gray-900 dark:text-white">
              Log In <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="bg-gray-50 py-24 sm:py-32 dark:bg-gray-900">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
              Why use an LLM Council?
            </h2>
            <p className="mt-4 text-lg text-gray-600 dark:text-gray-400">
              One model hallucinates. Five models deliberate.
            </p>
          </div>
          <div className="mt-16 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.name} className="relative rounded-2xl border border-gray-200 bg-white p-8 shadow-sm transition-shadow hover:shadow-md dark:border-gray-800 dark:bg-gray-950">
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <feature.icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold leading-8 text-gray-900 dark:text-white">{feature.name}</h3>
                <p className="mt-2 text-base leading-7 text-gray-600 dark:text-gray-400">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

const features = [
  {
    name: 'Multi-Model Reasoning',
    description: 'Run GPT-4, Claude 3, and Mistral simultaneously on the same problem to get diverse perspectives.',
    icon: Layers,
  },
  {
    name: 'AI Evaluation & Voting',
    description: ' specialized evaluator models review each response and vote for the most accurate and logical solution.',
    icon: Vote,
  },
  {
    name: 'Consensus Synthesis',
    description: 'The final answer is synthesized from the best parts of the top-voted responses, filtering out errors.',
    icon: BrainCircuit,
  },
];
