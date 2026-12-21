"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { dailyProblems } from "@/lib/problems"
import SubscribeBox from '@/components/SubscribeBox'

type AttemptEvent = 'wrong' | 'hint' | 'correct';

const getPaceEmoji = (seconds: number): string => {
  if (seconds < 60) return "⚡";     // < 1 min
  if (seconds < 600) return "🧠";    // 1 - 10 min
  if (seconds < 3600) return "☕";   // 10 min - 1 h
  return "🦥";                       // > 1 h
};

const symbolMap: Record<AttemptEvent, string> = {
  wrong: "✖",
  hint: "?",
  correct: "✔",
};

export default function Home() {
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'idle' | 'success' | 'error', message: string }>({ status: 'idle', message: '' });
  
  const [isSolved, setIsSolved] = useState(false);
  const [startTime, setStartTime] = useState<number>(0);
  const [timeTaken, setTimeTaken] = useState<string>("");
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [attemptHistory, setAttemptHistory] = useState<AttemptEvent[]>([]);
  const [streak, setStreak] = useState(0);
  const [isClient, setIsClient] = useState(false);
  const [includeTime, setIncludeTime] = useState(true);

  const [activeProblem, setActiveProblem] = useState(dailyProblems[0]);

  // Fechas de hoy y ayer en formato YYYY-MM-DD (hora local)
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

  const pastProblems = dailyProblems
    .filter(p => p.date <= todayStr)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  useEffect(() => {
    setIsClient(true);

    const params = new URLSearchParams(window.location.search);
    const problemIdFromUrl = params.get('id');
    
    let currentProblem = dailyProblems.find(p => p.date === todayStr) || dailyProblems[0];
    
    if (problemIdFromUrl) {
      const foundProblem = dailyProblems.find(p => p.id === problemIdFromUrl);
      if (foundProblem) {
        currentProblem = foundProblem;
      }
    }
    
    setActiveProblem(currentProblem);

    // 1. Validación de la racha al cargar la página
    const savedStreak = localStorage.getItem('dailyProblem_Streak');
    const lastSolvedDate = localStorage.getItem('dailyProblem_LastSolvedDate');

    if (savedStreak && lastSolvedDate) {
      if (lastSolvedDate === todayStr || lastSolvedDate === yesterdayStr) {
        setStreak(parseInt(savedStreak, 10));
      } else {
        setStreak(0);
        localStorage.setItem('dailyProblem_Streak', '0');
      }
    } else {
      setStreak(0);
    }

    // 2. Estado del problema y temporizador persistente
    const savedState = localStorage.getItem(`dailyProblem_${currentProblem.id}`);
    if (savedState) {
      const data = JSON.parse(savedState);
      setIsSolved(true);
      setShowHint(data.usedHint);
      setTimeTaken(data.time);
      setElapsedSeconds(data.elapsedSeconds ?? 0);
      setAttemptHistory(
        data.history ?? (data.usedHint ? ['hint', 'correct'] : ['correct'])
      );
      setFeedback({
        status: 'success',
        message: `${currentProblem.successMessage} You solved it in ${data.time}.`
      });
    } else {
      const startTimeKey = `dailyProblem_startTime_${currentProblem.id}`;
      const savedStartTime = localStorage.getItem(startTimeKey);
      
      if (savedStartTime) {
        setStartTime(parseInt(savedStartTime, 10));
      } else {
        const nowTime = Date.now();
        setStartTime(nowTime);
        localStorage.setItem(startTimeKey, nowTime.toString());
      }
    }
  }, [todayStr, yesterdayStr]);

  const normalizeNumberString = (raw: string): string => {
    let s = raw.trim().toLowerCase().replace(/[$€£%\s]/g, '');
    // Si usa coma como decimal (ej. "14,7" o "0,25"), la convierte a punto
    if (/^-?\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      // Si no, quita comas de miles (ej. "1,000")
      s = s.replace(/,/g, '');
    }
    return s;
  };

  const parseNumeric = (val: string): number | null => {
    if (/^-?\d+(\.\d+)?\/-?\d+(\.\d+)?$/.test(val)) {
      const [num, den] = val.split('/').map(Number);
      return den !== 0 ? num / den : null;
    }
    if (/^-?\d+(\.\d+)?$/.test(val)) {
      return parseFloat(val);
    }
    return null;
  };

  const matchesWithTolerance = (
    inputNum: number,
    targetNum: number,
    allowMargin: boolean
  ): boolean => {
    // Coincidencia exacta
    if (Math.abs(inputNum - targetNum) < 1e-6) return true;
    if (!allowMargin) return false;

    // Acepta redondeos exactos a 2 decimales, 1 decimal o entero (si es >= 1)
    if (Math.abs(inputNum - Number(targetNum.toFixed(2))) < 1e-6) return true;
    if (Math.abs(inputNum - Number(targetNum.toFixed(1))) < 1e-6) return true;
    if (targetNum >= 1 && inputNum === Math.round(targetNum)) return true;

    // Margen de error: ±0.1 para números >= 1 (ej. 14.7 o 87.5%)
    // y ±0.01 para decimales < 1 (ej. 0.875)
    const tolerance = Math.abs(targetNum) < 1 ? 0.01 + 1e-6 : 0.1 + 1e-6;
    return Math.abs(inputNum - targetNum) <= tolerance;
  };

  const handleToggleHint = () => {
    if (!showHint && !attemptHistory.includes('hint')) {
      setAttemptHistory(prev => [...prev, 'hint']);
    }
    setShowHint(!showHint);
  };

  const handleSubmit = () => {
    if (isSolved) return;

    const inputHasPercent = answer.includes('%');
    const cleanInput = normalizeNumberString(answer);
    if (!cleanInput) return;

    const rawValidAnswers = activeProblem.answer.split('|');
    const inputNum = parseNumeric(cleanInput);

    const isCorrect = rawValidAnswers.some((rawExpected) => {
      const expectedHasPercent = rawExpected.includes('%');
      const cleanExpected = normalizeNumberString(rawExpected);

      if (cleanInput === cleanExpected) return true;

      const expectedNum = parseNumeric(cleanExpected);
      if (inputNum === null || expectedNum === null) return false;

      // Permite margen si la respuesta esperada es fracción, decimal o porcentaje
      // (mantiene estrictos los enteros exactos como 5, 24 o 180)
      const isNonInteger =
        cleanExpected.includes('/') ||
        cleanExpected.includes('.') ||
        expectedHasPercent;

      // 1. Comparación directa (ej. 7/8 === 14/16 === 0.875, o 14.7 ≈ 14.6)
      if (matchesWithTolerance(inputNum, expectedNum, isNonInteger)) {
        return true;
      }

      // 2. El usuario puso "%" y la respuesta esperada es fracción o decimal <= 1
      // (ej. espera "7/8" o "0.875" y el usuario escribe "87.5%" o "88%")
      if (inputHasPercent && !expectedHasPercent && expectedNum <= 1) {
        if (matchesWithTolerance(inputNum, expectedNum * 100, true)) {
          return true;
        }
      }

      // 3. La respuesta esperada tiene "%" y el usuario puso decimal o fracción
      // (ej. espera "25%" y el usuario escribe "0.25" o "1/4")
      if (expectedHasPercent && !inputHasPercent) {
        if (matchesWithTolerance(inputNum, expectedNum / 100, true)) {
          return true;
        }
      }

      return false;
    });

    if (isCorrect) {
      const endTime = Date.now();
      const diffInSeconds = Math.max(0, Math.floor((endTime - startTime) / 1000));
      const minutes = Math.floor(diffInSeconds / 60);
      const seconds = diffInSeconds % 60;
      const formattedTime = `${minutes}m ${seconds}s`;

      const finalHistory: AttemptEvent[] = [...attemptHistory, 'correct'];

      setIsSolved(true);
      setTimeTaken(formattedTime);
      setElapsedSeconds(diffInSeconds);
      setAttemptHistory(finalHistory);

      // Cálculo de racha: Solo suma si el problema resuelto es el reto de HOY
      let updatedStreak = streak;
      if (activeProblem.date === todayStr) {
        const lastSolvedDate = localStorage.getItem('dailyProblem_LastSolvedDate');
        if (lastSolvedDate === yesterdayStr) {
          updatedStreak = streak + 1;
        } else if (lastSolvedDate === todayStr) {
          updatedStreak = streak;
        } else {
          updatedStreak = 1;
        }
        setStreak(updatedStreak);
        localStorage.setItem('dailyProblem_Streak', updatedStreak.toString());
        localStorage.setItem('dailyProblem_LastSolvedDate', todayStr);
      }

      setFeedback({
        status: 'success',
        message: `${activeProblem.successMessage} You solved it in ${formattedTime}.`
      });

      localStorage.setItem(`dailyProblem_${activeProblem.id}`, JSON.stringify({
        solved: true,
        usedHint: showHint || finalHistory.includes('hint'),
        time: formattedTime,
        elapsedSeconds: diffInSeconds,
        history: finalHistory
      }));

      localStorage.removeItem(`dailyProblem_startTime_${activeProblem.id}`);

    } else {
      setAttemptHistory(prev => [...prev, 'wrong']);
      setFeedback({ status: 'error', message: 'Incorrect.' });
    }
  };

  const handleShare = () => {
    const problemNumber = activeProblem.id.split('-')[0];
    const isPerfect = attemptHistory.length === 1 && attemptHistory[0] === 'correct';
    const track = isPerfect
      ? "✔ 1st Try"
      : attemptHistory.map((event) => symbolMap[event]).join(" ");
    const paceEmoji = includeTime ? getPaceEmoji(elapsedSeconds) : "";
    const streakText = streak > 1 ? `🔥 ${streak}` : "";

    const metaParts = [paceEmoji, streakText].filter(Boolean).join(" · ");
    const statsLine = metaParts ? `${track}  ${metaParts}` : track;
    const problemLink = `https://thedailyproblem.com/?id=${activeProblem.id}`;

    const shareText = [
      `The Daily Problem #${problemNumber} — ${activeProblem.title}`,
      statsLine,
      problemLink
    ].join("\n");

    navigator.clipboard.writeText(shareText).then(() => {
      alert("Results copied to clipboard! Ready to paste on X, WhatsApp, etc.");
    });
  };

  if (!isClient) return null; 

  return (
    <main className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-12">

        <header className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between w-full">
          <div className="flex items-center gap-4 cursor-pointer" onClick={() => window.location.href = '/'}>
            <img src="/logo.svg" alt="The Daily Problem Logo" className="w-16 h-16 object-contain rounded-xl shadow-sm" />
            <div className="text-left">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">The Daily Problem</h1>
              <p className="mt-1 text-sm sm:text-base text-slate-600">No formulas. Just pure logic.</p>
            </div>
          </div>
          
          <div className="flex-1 flex justify-center">
            <SubscribeBox variant="button" />
          </div>
          
          <div className="flex flex-col items-center rounded-lg bg-orange-100 px-4 py-2 text-orange-600 shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider">Current Streak</span>
            <span className="text-xl font-black">🔥 {streak}</span>
          </div>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex items-center justify-between">
            <span className="text-sm font-semibold uppercase tracking-wider text-blue-600">
              {activeProblem.date === todayStr ? "Today's Challenge" : "Archived Challenge"}
            </span>
            <span className="text-sm text-slate-400">{activeProblem.displayDate}</span>
          </div>
          
          <h2 className="mb-4 text-xl font-bold text-slate-900">{activeProblem.title}</h2>
          <div className="space-y-4 text-slate-700">
            <p>{activeProblem.context}</p>
            
            {/* @ts-ignore */}
            {activeProblem.imageUrl && (
              <div className="my-6 flex justify-center">
                <img 
                  // @ts-ignore
                  src={activeProblem.imageUrl} 
                  alt={activeProblem.title} 
                  className="rounded-lg border border-slate-200 shadow-sm max-w-full h-auto object-contain max-h-[300px]"
                />
              </div>
            )}

            <ul className="list-inside list-disc space-y-2 pl-2">
              {activeProblem.options.map((option, idx) => {
                const splitOption = option.split(':');
                return (
                  <li key={idx}>
                    {splitOption.length > 1 ? (
                      <><strong>{splitOption[0]}:</strong>{splitOption.slice(1).join(':')}</>
                    ) : (
                      option
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 font-medium">Question: {activeProblem.question}</p>
          </div>

          <div className="mt-8 flex flex-col gap-4">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-start">
              <Input 
                type="text" 
                placeholder={isSolved ? "Solved!" : "e.g., 45.2"} 
                className="w-full sm:max-w-[200px]"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                disabled={isSolved}
              />
              <Button onClick={handleSubmit} disabled={isSolved} className="w-full sm:w-auto">
                Submit Answer
              </Button>
              {!isSolved && (
                <Button variant="outline" onClick={handleToggleHint} className="w-full sm:w-auto">
                  {showHint ? "Hide Hint" : "Need a Hint?"}
                </Button>
              )}
            </div>

            {feedback.status !== 'idle' && (
              <div className={`rounded-lg p-4 text-sm font-medium ${feedback.status === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                {feedback.message}
              </div>
            )}

            {showHint && !isSolved && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <strong>Hint:</strong> {activeProblem.hint}
              </div>
            )}

            {isSolved && (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center mt-2">
                  <Button onClick={handleShare} className="w-full bg-blue-600 hover:bg-blue-700 sm:w-auto">
                    Share Result 📤
                  </Button>
                  <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={includeTime} 
                      onChange={(e) => setIncludeTime(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Include pace badge
                  </label>
                </div>

                <div className="mt-2">
                  <SubscribeBox variant="victory" />
                </div>
              </>
            )}
          </div>
        </section>

        <section className="pt-8">
          <h2 className="mb-6 text-lg font-semibold tracking-tight text-slate-900">Problem Archive</h2>
          <div className="relative">
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {pastProblems.map((problem) => (
                <li
                  key={problem.id}
                  onClick={() => window.location.href = `/?id=${problem.id}`}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-blue-400 hover:shadow-md cursor-pointer"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {problem.displayDate}
                    </span>
                    {/* @ts-ignore */}
                    {problem.top && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                        ⭐ TOP
                      </span>
                    )}
                  </div>
                  <span className="block text-sm font-semibold text-slate-900">{problem.title}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </main>
  )
}