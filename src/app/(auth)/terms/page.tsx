import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms and privacy" };

// Plain-language terms for a free portfolio demo. Not legal advice; review before any commercial use.
export default function TermsPage() {
  return (
    <article className="panel terms-page p-6 text-sm leading-6 text-slate-600">
      <h1 className="text-2xl font-semibold tracking-tight">Terms and privacy</h1>
      <p className="mt-1 text-xs text-slate-400">Last updated 8 December 2026</p>

      <h2>A free demo, provided as is</h2>
      <p>Groundwork is a free portfolio project. It may change, slow down, lose data or stop at any time, and comes with no warranty or support guarantee.</p>

      <h2>AI answers can be wrong</h2>
      <p>Answers are written by an AI model and can be incomplete, outdated or wrong. Always check the Sources under document answers. General AI answers have no sources.</p>
      <p>Groundwork does not give medical, legal, financial or other professional advice. Ask a qualified professional before acting on anything important.</p>

      <h2>Who can use it</h2>
      <p>You must be at least 16 years old, or the minimum age for digital consent where you live if that is higher.</p>

      <h2>Acceptable use</h2>
      <ul>
        <li>Upload only documents you own or have the right to use.</li>
        <li>Don’t upload other people’s personal or sensitive data without their permission.</li>
        <li>Don’t use Groundwork for anything illegal, harmful or abusive, or to attack, overload or probe the service.</li>
      </ul>
      <p>Accounts that break these rules may be removed with their data.</p>

      <h2>Your content</h2>
      <p>You keep all rights to the documents you upload and the answers you receive. Groundwork uses them only to run the service for you. The app’s source code is open source under the MIT License.</p>

      <h2>What happens to your data</h2>
      <ul>
        <li>Your account, PDFs, text passages and chats are stored in Supabase. Each account sees only its own documents and conversations.</li>
        <li>To write an answer, your question and the matching passages are sent to the project’s Hugging Face GPU Space. They are used only to generate that answer; the app does not keep them there.</li>
        <li>The site is hosted on Vercel. No data is sold, used for advertising or used to train models by this project.</li>
      </ul>
      <p>
        Providers’ policies:{" "}
        <a href="https://supabase.com/privacy" target="_blank" rel="noreferrer">Supabase</a>,{" "}
        <a href="https://huggingface.co/privacy" target="_blank" rel="noreferrer">Hugging Face</a>,{" "}
        <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noreferrer">Vercel</a>.
      </p>

      <h2>Why we process your data</h2>
      <ul>
        <li><strong>To provide the service you signed up for:</strong> your account, stored documents, chats and generated answers.</li>
        <li><strong>To keep it safe and fair (legitimate interest):</strong> sign-in security, abuse prevention and the daily limit on shared GPU answers.</li>
      </ul>
      <p>Your email is used only for signing in and account emails such as password reset links, sent through <a href="https://www.brevo.com/legal/privacypolicy/" target="_blank" rel="noreferrer">Brevo</a>. No marketing emails are sent.</p>

      <h2>Cookies</h2>
      <p>Groundwork uses only the cookies needed to keep you signed in. Your browser also stores your theme and layout preferences on your own device. There are no analytics, advertising or tracking cookies, so no cookie banner is needed.</p>

      <h2>Keeping and deleting data</h2>
      <p>You can delete any document (file and passages) or conversation yourself at any time. Nothing else is deleted automatically, but demo data may be wiped without notice, so keep your own copies.</p>
      <p>You can delete your whole account at any time from <strong>My Account → Delete account</strong>. This immediately and permanently removes your account, PDFs, search index and conversations.</p>

      <h2>Your rights</h2>
      <p>You can delete your account yourself, and ask to see, correct or export your personal data, or object to how it is used. If you are in the EU or UK you can also complain to your data protection authority.</p>
      <p>If personal data is ever exposed in a security incident, affected users will be told by email and, where the law requires, the authority will be notified within 72 hours.</p>

      <h2>Who runs Groundwork</h2>
      <p>
        Groundwork is run by its developer,{" "}
        <a href="https://github.com/Adarsh619" target="_blank" rel="noreferrer">Adarsh619</a>. For privacy requests or questions, open an issue on the{" "}
        <a href="https://github.com/Adarsh619/RAG-Knowledge-Assistant/issues" target="_blank" rel="noreferrer">project’s GitHub page</a>{" "}
        and ask for a private reply; don’t post personal details there.
      </p>

      <p className="mt-6 border-t border-slate-100 pt-4 text-center">
        <Link href="/signup" className="font-semibold text-emerald-800 hover:underline">Create an account</Link>
        {" · "}
        <Link href="/login" className="font-semibold text-emerald-800 hover:underline">Sign in</Link>
      </p>
    </article>
  );
}
