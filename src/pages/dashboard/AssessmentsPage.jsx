/**
 * @file AssessmentsPage.jsx
 * @description Merges the former "quizzes" and "flashcards" tabs into one
 * /dashboard/assessments route, switched via a segmented control. The active
 * view and, for quizzes, the active quiz id are both URL search params
 * (?view=quizzes|flashcards&quiz=<id>) so the selection is deep-linkable and
 * survives a refresh.
 */

import { useOutletContext, useSearchParams } from 'react-router-dom';
import QuizzesTab from '../../components/QuizzesTab';
import FlashcardsTab from '../../components/FlashcardsTab';

const VIEWS = [
  { id: 'quizzes', label: 'My Quizzes' },
  { id: 'flashcards', label: 'Flashcards' },
];

export default function AssessmentsPage() {
  const { fileManager } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();

  const view = searchParams.get('view') === 'flashcards' ? 'flashcards' : 'quizzes';
  const activeQuizId = searchParams.get('quiz');

  const setActiveQuizId = (quizId) => {
    const next = new URLSearchParams(searchParams);
    if (quizId) {
      next.set('quiz', quizId);
    } else {
      next.delete('quiz');
    }
    setSearchParams(next);
  };

  const selectView = (nextView) => {
    if (nextView === view) return;
    setSearchParams(nextView === 'quizzes' ? {} : { view: nextView });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="tablist"
        aria-label="Assessment type"
        className="mb-4 inline-flex w-fit rounded-lg border border-border bg-surface p-1"
      >
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => selectView(id)}
            className={
              'cursor-pointer rounded-md px-4 py-2 text-sm font-medium transition-colors duration-200 ' +
              (view === id
                ? 'bg-primary-500 text-on-primary'
                : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary')
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1">
        {view === 'quizzes' ? (
          <QuizzesTab activeQuizId={activeQuizId} setActiveQuizId={setActiveQuizId} />
        ) : (
          <FlashcardsTab uploadedFiles={fileManager.uploadedFiles} />
        )}
      </div>
    </div>
  );
}
