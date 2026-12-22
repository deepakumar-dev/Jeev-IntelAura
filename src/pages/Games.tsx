import { useEffect, useRef, useState, type TouchEvent } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Brain, Circle, Gamepad2,
  RotateCcw, Sparkles, Star, Trophy, X,
} from "lucide-react";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import "./Games.css";

type GameId = "memory" | "tictactoe" | "2048" | "snake" | "stars";
type Mark = "X" | "O" | null;

const games: { id: GameId; title: string; summary: string; detail: string; emoji: string; tone: string }[] = [
  { id: "memory", title: "Memory Match", summary: "Flip cards and find every pair.", detail: "A quick brain break · 12 cards", emoji: "🧠", tone: "purple" },
  { id: "tictactoe", title: "Tic-Tac-Toe", summary: "Take on IntelAura in a classic.", detail: "You play X · IntelAura plays O", emoji: "⭕", tone: "blue" },
  { id: "2048", title: "2048", summary: "Slide and combine tiles to reach 2048.", detail: "Use arrow keys or the buttons", emoji: "🔢", tone: "orange" },
  { id: "snake", title: "Snake Garden", summary: "Guide your snake to the berries.", detail: "Keyboard, touch, and buttons", emoji: "🐍", tone: "green" },
  { id: "stars", title: "Star Catch", summary: "Catch as many stars as you can.", detail: "A cheerful 30-second challenge", emoji: "⭐", tone: "pink" },
];

const memoryFaces = ["🚀", "🌈", "🐼", "🎨", "⭐", "🦋"];
type MemoryCard = { id: number; face: string };

function makeMemoryCards(): MemoryCard[] {
  const cards = [...memoryFaces, ...memoryFaces].map((face, id) => ({ id, face }));
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [cards[index], cards[swapIndex]] = [cards[swapIndex], cards[index]];
  }
  return cards;
}

function MemoryGame() {
  const [cards, setCards] = useState(makeMemoryCards);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("ia-memory-best")) || 0);
  const lockRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const complete = matched.length === cards.length;

  useEffect(() => {
    if (complete && (!best || moves < best)) {
      setBest(moves);
      localStorage.setItem("ia-memory-best", String(moves));
    }
  }, [best, complete, moves]);

  useEffect(() => () => { if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current); }, []);

  function reset() {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    lockRef.current = false;
    setCards(makeMemoryCards());
    setRevealed([]);
    setMatched([]);
    setMoves(0);
  }

  function flipCard(id: number) {
    if (lockRef.current || revealed.includes(id) || matched.includes(id)) return;
    const next = [...revealed, id];
    if (next.length < 2) {
      setRevealed(next);
      return;
    }
    setMoves((current) => current + 1);
    const first = cards.find((card) => card.id === next[0]);
    const second = cards.find((card) => card.id === next[1]);
    if (first?.face === second?.face) {
      setMatched((current) => [...current, ...next]);
      setRevealed([]);
      return;
    }
    setRevealed(next);
    lockRef.current = true;
    timeoutRef.current = window.setTimeout(() => {
      setRevealed([]);
      lockRef.current = false;
      timeoutRef.current = null;
    }, 850);
  }

  return <div className="gm-game-body gm-memory-game">
    <div className="gm-game-stats"><span><Brain size={15} /> {moves} {moves === 1 ? "move" : "moves"}</span><span><Trophy size={15} /> {best ? `Best: ${best}` : "Best: —"}</span></div>
    <div className="gm-memory-grid" aria-label="Memory cards">
      {cards.map((card) => {
        const open = revealed.includes(card.id) || matched.includes(card.id);
        return <button type="button" key={card.id} className={`gm-memory-card${open ? " open" : ""}${matched.includes(card.id) ? " matched" : ""}`} onClick={() => flipCard(card.id)} aria-label={open ? `Card ${card.face}` : "Reveal card"} aria-pressed={open}>
          <span>{open ? card.face : <Sparkles size={20} />}</span>
        </button>;
      })}
    </div>
    <div className="gm-game-footer"><p>{complete ? `Brilliant! You found every pair in ${moves} moves.` : "Find the matching pairs. Take your time and have fun."}</p><button type="button" className="gm-soft-button" onClick={reset}><RotateCcw size={15} /> New round</button></div>
  </div>;
}

const winningLines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function getWinner(board: Mark[]): Mark {
  for (const [a, b, c] of winningLines) if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  return null;
}

function chooseComputerMove(board: Mark[]) {
  const open = board.map((mark, index) => mark ? -1 : index).filter((index) => index >= 0);
  for (const mark of ["O", "X"] as const) {
    for (const spot of open) {
      const next = [...board];
      next[spot] = mark;
      if (getWinner(next) === mark) return spot;
    }
  }
  if (open.includes(4)) return 4;
  const corners = open.filter((spot) => [0, 2, 6, 8].includes(spot));
  const options = corners.length ? corners : open;
  return options[Math.floor(Math.random() * options.length)];
}

function TicTacToeGame() {
  const [board, setBoard] = useState<Mark[]>(Array(9).fill(null));
  const [score, setScore] = useState({ wins: 0, draws: 0 });
  const winner = getWinner(board);
  const xMoves = board.filter((mark) => mark === "X").length;
  const oMoves = board.filter((mark) => mark === "O").length;
  const finished = Boolean(winner) || board.every(Boolean);

  useEffect(() => {
    if (finished || xMoves <= oMoves) return;
    const timeout = window.setTimeout(() => {
      setBoard((current) => {
        if (getWinner(current) || current.every(Boolean)) return current;
        const spot = chooseComputerMove(current);
        if (spot === undefined) return current;
        const next = [...current];
        next[spot] = "O";
        return next;
      });
    }, 420);
    return () => window.clearTimeout(timeout);
  }, [finished, oMoves, xMoves]);

  useEffect(() => {
    if (winner === "X") setScore((current) => ({ ...current, wins: current.wins + 1 }));
    else if (!winner && board.every(Boolean)) setScore((current) => ({ ...current, draws: current.draws + 1 }));
  }, [board, winner]);

  function play(index: number) {
    if (board[index] || winner || board.every(Boolean) || xMoves !== oMoves) return;
    setBoard((current) => current.map((mark, spot) => spot === index ? "X" : mark));
  }

  const status = winner === "X" ? "You got three in a row!" : winner === "O" ? "IntelAura wins this round." : board.every(Boolean) ? "A draw. Nicely played!" : xMoves > oMoves ? "IntelAura is thinking…" : "Your turn — pick a square.";

  return <div className="gm-game-body gm-tic-game">
    <div className="gm-game-stats"><span><Trophy size={15} /> Wins: {score.wins}</span><span>Draws: {score.draws}</span></div>
    <p className="gm-tic-status" aria-live="polite">{status}</p>
    <div className="gm-tic-board" aria-label="Tic-Tac-Toe board">
      {board.map((mark, index) => <button type="button" key={index} className={`gm-tic-cell${mark ? ` ${mark.toLowerCase()}` : ""}`} onClick={() => play(index)} disabled={Boolean(mark) || finished || xMoves !== oMoves} aria-label={`Square ${index + 1}${mark ? `, ${mark}` : ", empty"}`}>
        {mark === "X" ? <X size={31} strokeWidth={2.4} /> : mark === "O" ? <Circle size={28} strokeWidth={2.4} /> : null}
      </button>)}
    </div>
    <div className="gm-game-footer"><p>You are X · IntelAura is O</p><button type="button" className="gm-soft-button" onClick={() => setBoard(Array(9).fill(null))}><RotateCcw size={15} /> New round</button></div>
  </div>;
}

type Direction = "left" | "right" | "up" | "down";
type MoveResult = { board: number[][]; gained: number; moved: boolean };

function spawnTile(board: number[][]) {
  const empty: [number, number][] = [];
  board.forEach((row, y) => row.forEach((value, x) => { if (!value) empty.push([y, x]); }));
  if (!empty.length) return board;
  const [y, x] = empty[Math.floor(Math.random() * empty.length)];
  const next = board.map((row) => [...row]);
  next[y][x] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function new2048Board() {
  return spawnTile(spawnTile(Array.from({ length: 4 }, () => Array(4).fill(0))));
}

function collapseLine(line: number[]) {
  const values = line.filter(Boolean);
  const result: number[] = [];
  let gained = 0;
  for (let index = 0; index < values.length; index += 1) {
    if (values[index] === values[index + 1]) {
      const merged = values[index] * 2;
      result.push(merged);
      gained += merged;
      index += 1;
    } else result.push(values[index]);
  }
  while (result.length < 4) result.push(0);
  return { line: result, gained };
}

function move2048(board: number[][], direction: Direction): MoveResult {
  const next = Array.from({ length: 4 }, () => Array(4).fill(0));
  let gained = 0;
  for (let lineIndex = 0; lineIndex < 4; lineIndex += 1) {
    const source = direction === "left" || direction === "right"
      ? [...board[lineIndex]]
      : board.map((row) => row[lineIndex]);
    if (direction === "right" || direction === "down") source.reverse();
    const collapsed = collapseLine(source);
    gained += collapsed.gained;
    const values = direction === "right" || direction === "down" ? collapsed.line.reverse() : collapsed.line;
    for (let position = 0; position < 4; position += 1) {
      if (direction === "left" || direction === "right") next[lineIndex][position] = values[position];
      else next[position][lineIndex] = values[position];
    }
  }
  const moved = next.some((row, y) => row.some((value, x) => value !== board[y][x]));
  return { board: moved ? spawnTile(next) : board, gained, moved };
}

function canMove2048(board: number[][]) {
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) {
    if (!board[y][x] || (x < 3 && board[y][x] === board[y][x + 1]) || (y < 3 && board[y][x] === board[y + 1][x])) return true;
  }
  return false;
}

const tileColors: Record<number, string> = { 2: "two", 4: "four", 8: "eight", 16: "sixteen", 32: "thirtytwo", 64: "sixtyfour", 128: "hundred", 256: "hundred", 512: "hundred", 1024: "thousand", 2048: "goal" };

function Game2048() {
  const [board, setBoard] = useState(new2048Board);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("ia-2048-best")) || 0);
  const [won, setWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const gameOver = !canMove2048(board);

  useEffect(() => {
    if (score > best) {
      setBest(score);
      localStorage.setItem("ia-2048-best", String(score));
    }
  }, [best, score]);

  function slide(direction: Direction) {
    if (gameOver || (won && !keepPlaying)) return;
    const result = move2048(board, direction);
    if (!result.moved) return;
    setBoard(result.board);
    setScore((current) => current + result.gained);
    if (!won && result.board.some((row) => row.includes(2048))) setWon(true);
  }

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const direction: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
      const selected = direction[event.key];
      if (!selected) return;
      event.preventDefault();
      slide(selected);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  function reset() {
    setBoard(new2048Board());
    setScore(0);
    setWon(false);
    setKeepPlaying(false);
  }

  return <div className="gm-game-body gm-2048-game">
    <div className="gm-game-stats"><span>Score: {score}</span><span><Trophy size={15} /> Best: {best}</span><button type="button" className="gm-soft-button" onClick={reset}><RotateCcw size={15} /> New game</button></div>
    {won && <div className="gm-game-banner">You made 2048! Keep going or start a new game.<button type="button" onClick={() => setKeepPlaying(true)}>Keep playing</button></div>}
    {gameOver && <div className="gm-game-banner">No more moves. Your score: {score}<button type="button" onClick={reset}>Try again</button></div>}
    <div className="gm-2048-board" aria-label="2048 game board">
      {board.flatMap((row, y) => row.map((value, x) => <div key={`${y}-${x}`} className={`gm-2048-tile ${tileColors[value] || "large"}`} aria-label={value ? String(value) : "empty"}>{value || ""}</div>))}
    </div>
    <div className="gm-2048-controls" aria-label="Move tiles">
      <button type="button" onClick={() => slide("left")} aria-label="Move left"><ArrowLeft size={18} /></button><button type="button" onClick={() => slide("up")} aria-label="Move up"><ArrowUp size={18} /></button><button type="button" onClick={() => slide("down")} aria-label="Move down"><ArrowDown size={18} /></button><button type="button" onClick={() => slide("right")} aria-label="Move right"><ArrowRight size={18} /></button>
    </div>
    <p className="gm-how-to">Use your keyboard arrow keys or tap a direction. Match equal tiles to add them together.</p>
  </div>;
}

type Point = { x: number; y: number };

const snakeDirections: Record<Direction, Point> = {
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
};

function randomFood(snake: Point[]): Point {
  let point: Point;
  do { point = { x: Math.floor(Math.random() * 16), y: Math.floor(Math.random() * 16) }; }
  while (snake.some((part) => part.x === point.x && part.y === point.y));
  return point;
}

function SnakeGame() {
  const startSnake = (): Point[] => [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 5, y: 8 }];
  const [snake, setSnake] = useState<Point[]>(startSnake);
  const [food, setFood] = useState<Point>(() => randomFood(startSnake()));
  const [direction, setDirection] = useState<Direction>("right");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("ia-snake-best")) || 0);
  const [gameOver, setGameOver] = useState(false);
  const touchStart = useRef<Point | null>(null);

  useEffect(() => {
    if (score > best) {
      setBest(score);
      localStorage.setItem("ia-snake-best", String(score));
    }
  }, [best, score]);

  useEffect(() => {
    if (gameOver) return;
    const handleKey = (event: KeyboardEvent) => {
      const keyDirection: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down" };
      const next = keyDirection[event.key] || keyDirection[event.key.toLowerCase()];
      if (!next) return;
      event.preventDefault();
      setDirection((current) => {
        const change = snakeDirections[next];
        const old = snakeDirections[current];
        return change.x + old.x === 0 && change.y + old.y === 0 ? current : next;
      });
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [gameOver]);

  useEffect(() => {
    if (gameOver) return;
    const timeout = window.setTimeout(() => {
      const vector = snakeDirections[direction];
      const head = { x: snake[0].x + vector.x, y: snake[0].y + vector.y };
      const eating = head.x === food.x && head.y === food.y;
      const body = eating ? snake : snake.slice(0, -1);
      if (head.x < 0 || head.x >= 16 || head.y < 0 || head.y >= 16 || body.some((part) => part.x === head.x && part.y === head.y)) {
        setGameOver(true);
        return;
      }
      const nextSnake = [head, ...body];
      setSnake(nextSnake);
      if (eating) {
        setScore((current) => current + 1);
        setFood(randomFood(nextSnake));
      }
    }, 145);
    return () => window.clearTimeout(timeout);
  }, [direction, food, gameOver, snake]);

  function turn(next: Direction) {
    setDirection((current) => {
      const change = snakeDirections[next];
      const old = snakeDirections[current];
      return change.x + old.x === 0 && change.y + old.y === 0 ? current : next;
    });
  }

  function reset() {
    const nextSnake = startSnake();
    setSnake(nextSnake);
    setFood(randomFood(nextSnake));
    setDirection("right");
    setScore(0);
    setGameOver(false);
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (!touchStart.current) return;
    const dx = event.changedTouches[0].clientX - touchStart.current.x;
    const dy = event.changedTouches[0].clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? "right" : "left");
    else turn(dy > 0 ? "down" : "up");
  }

  return <div className="gm-game-body gm-snake-game">
    <div className="gm-game-stats"><span><Star size={15} /> Berries: {score}</span><span><Trophy size={15} /> Best: {best}</span><button type="button" className="gm-soft-button" onClick={reset}><RotateCcw size={15} /> New run</button></div>
    <div className="gm-snake-board" role="img" aria-label={`Snake garden board. ${score} berries collected.`} onTouchStart={(event) => { touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }} onTouchEnd={onTouchEnd}>
      {Array.from({ length: 256 }, (_, index) => {
        const x = index % 16;
        const y = Math.floor(index / 16);
        const bodyIndex = snake.findIndex((part) => part.x === x && part.y === y);
        const isFood = food.x === x && food.y === y;
        return <span key={index} className={`gm-snake-cell${bodyIndex === 0 ? " head" : bodyIndex > 0 ? " body" : ""}${isFood ? " food" : ""}`}>{isFood ? "🍓" : bodyIndex === 0 ? "●" : ""}</span>;
      })}
      {gameOver && <div className="gm-snake-overlay"><strong>Oops, the snake bumped into something!</strong><span>You collected {score} {score === 1 ? "berry" : "berries"}.</span><button type="button" onClick={reset}><RotateCcw size={14} /> Try again</button></div>}
    </div>
    <div className="gm-snake-controls"><button type="button" onClick={() => turn("left")} aria-label="Turn left"><ArrowLeft size={18} /></button><div><button type="button" onClick={() => turn("up")} aria-label="Turn up"><ArrowUp size={18} /></button><button type="button" onClick={() => turn("down")} aria-label="Turn down"><ArrowDown size={18} /></button></div><button type="button" onClick={() => turn("right")} aria-label="Turn right"><ArrowRight size={18} /></button></div>
    <p className="gm-how-to">Use arrow keys, WASD, swipe, or tap a direction. Collect berries and avoid the walls and your tail.</p>
  </div>;
}

function StarCatchGame() {
  const [playing, setPlaying] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [score, setScore] = useState(0);
  const [star, setStar] = useState(() => Math.floor(Math.random() * 9));
  const [best, setBest] = useState(() => Number(localStorage.getItem("ia-star-catch-best")) || 0);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setTimeLeft((current) => current <= 1 ? 0 : current - 1), 1000);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => { if (timeLeft === 0) setPlaying(false); }, [timeLeft]);

  useEffect(() => {
    if (timeLeft === 0 && score > best) {
      setBest(score);
      localStorage.setItem("ia-star-catch-best", String(score));
    }
  }, [best, score, timeLeft]);

  function startRound() {
    setScore(0);
    setTimeLeft(30);
    setStar(Math.floor(Math.random() * 9));
    setPlaying(true);
  }

  function catchStar(index: number) {
    if (!playing || index !== star) return;
    setScore((current) => current + 1);
    setStar((current) => {
      const offset = 1 + Math.floor(Math.random() * 8);
      return (current + offset) % 9;
    });
  }

  return <div className="gm-game-body gm-star-game">
    <div className="gm-game-stats"><span><Star size={15} /> Stars: {score}</span><span>Time: {timeLeft}s</span><span><Trophy size={15} /> Best: {best}</span></div>
    <p className="gm-star-prompt" aria-live="polite">{playing ? "Tap the glowing star!" : timeLeft === 0 ? `Time! You caught ${score} stars.` : "Ready for a 30-second star-catching sprint?"}</p>
    <div className={`gm-star-grid${playing ? " playing" : ""}`}>
      {Array.from({ length: 9 }, (_, index) => <button type="button" key={index} className={`gm-star-spot${playing && index === star ? " active" : ""}`} onClick={() => catchStar(index)} disabled={!playing} aria-label={playing && index === star ? "Catch the star" : "Empty spot"}>{playing && index === star ? <Star size={27} fill="currentColor" /> : null}</button>)}
    </div>
    {!playing && <button type="button" className="gm-star-start" onClick={startRound}><Sparkles size={16} /> {timeLeft === 0 ? "Play again" : "Start catching"}</button>}
    <p className="gm-how-to">Look for the bright star and tap it before it moves. Your best score stays on this device.</p>
  </div>;
}

export default function Games() {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const activeDetails = games.find((game) => game.id === activeGame);

  return <div className="app-layout gm-shell">
    <Sidebar />
    <main className="main-area gm-main">
      <Topbar />
      <div className="gm-content">
        <section className="gm-hero">
          <div className="gm-hero-copy"><span className="gm-eyebrow"><Gamepad2 size={15} /> INTELAURA PLAYGROUND</span><h1>Pick a game.<br /><span>Make it a moment.</span></h1><p>Play at your own pace, collect a new high score, and have a little fun along the way.</p><div className="gm-hero-chips"><span><Sparkles size={13} /> Five quick games</span><span><Star size={13} /> Your best scores stay here</span></div></div>
          <div className="gm-hero-art" aria-hidden="true"><span className="gm-art-star star-one">✦</span><span className="gm-art-star star-two">✧</span><div className="gm-gamepad"><Gamepad2 size={76} strokeWidth={1.4} /></div><span className="gm-art-chip">PLAY A WHILE</span></div>
        </section>

        {activeGame && activeDetails ? <section className="gm-active-panel">
          <div className="gm-active-heading"><button type="button" className="gm-back-button" onClick={() => setActiveGame(null)}><ArrowLeft size={16} /> All games</button><div className="gm-active-title"><span className={`gm-game-emoji ${activeDetails.tone}`}>{activeDetails.emoji}</span><div><span className="gm-eyebrow">NOW PLAYING</span><h2>{activeDetails.title}</h2></div></div><span className="gm-active-detail">{activeDetails.detail}</span></div>
          {activeGame === "memory" ? <MemoryGame key={activeGame} /> : activeGame === "tictactoe" ? <TicTacToeGame key={activeGame} /> : activeGame === "2048" ? <Game2048 key={activeGame} /> : activeGame === "snake" ? <SnakeGame key={activeGame} /> : <StarCatchGame key={activeGame} />}
        </section> : <>
          <div className="gm-section-heading"><div><span className="gm-eyebrow">YOUR PLAYLIST</span><h2>Choose your next adventure</h2><p>Brain teasers, quick reflexes, and cozy classics. Pick what feels fun.</p></div><span className="gm-local-pill"><span /> Ready whenever you are</span></div>
          <div className="gm-game-grid">{games.map((game) => <article key={game.id} className={`gm-game-card ${game.tone}`}>
            <div className={`gm-game-emoji ${game.tone}`}>{game.emoji}</div><span className="gm-game-type">QUICK PLAY</span><h3>{game.title}</h3><p>{game.summary}</p><div className="gm-card-bottom"><span>{game.detail}</span><button type="button" onClick={() => setActiveGame(game.id)} aria-label={`Play ${game.title}`}>Play <ArrowRight size={15} /></button></div>
          </article>)}</div>
          <section className="gm-friendly-note"><span><Sparkles size={18} /></span><div><strong>Play at your own pace</strong><p>Your game runs locally in the browser. No scores or gameplay are sent to a server.</p></div></section>
        </>}
        <footer className="gm-footer">Jeev IntelAura <span>·</span> A playful pause in your day.</footer>
      </div>
    </main>
  </div>;
}
