// script.js – מעודכן עם מסך בחירת שמות, שמירה ב-localStorage, ונתיבים יחסיים

let currentPlayerIndex = 0;
let player1, player2;
let timer1, timer2;
let interval1, interval2;
let currentQuestionIndex = 0;
let currentTurn = 1;
let clapSound;

// ✅ מדיה יחסית (יעבוד בכל מחשב)
const battleSound = new Audio("sounds/battle.mp3");
let correctSound = new Audio("sounds/נכון.mp3");
let wrongSound = new Audio("sounds/טעות.mp3");
const timeoutSound = new Audio("sounds/נגמר הזמן.mp3");

// ✅ players גלובלי. אם יש window.players מקובץ אחר – ניקח אותו, אחרת נטען/נבנה במסך הגדרות
let players = Array.isArray(window.players) ? window.players : [];

/* =========================
   מסך הגדרות – בחירת שחקנים
   ========================= */
function renderSetupIfNeeded() {
  // אם כבר שמור – טען וסגור מסך הגדרות
  const saved = localStorage.getItem("arena_players");
  if (saved) {
    try {
      players = JSON.parse(saved);
      return false; // אין צורך להציג מסך הגדרות
    } catch {}
  }
  // אם כבר יש players בקוד – נציע להשתמש בהם או להגדיר חדשים
  const hasCodePlayers = Array.isArray(window.players) && window.players.length > 0;

  const style = document.createElement("style");
  style.textContent = `
    #setup-screen{direction:rtl;font-family:inherit;position:fixed;inset:0;background:#fff;z-index:9999;overflow:auto}
    #setup-wrap{max-width:720px;margin:24px auto;padding:16px 20px}
    #setup-wrap h2{margin:0 0 12px}
    #players-inputs .row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
    #players-inputs input, #players-inputs select, #player-count{padding:10px;border:1px solid #ddd;border-radius:10px}
    #setup-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    #setup-actions button{padding:10px 16px;border:0;border-radius:12px;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.08)}
    .primary{background:#1f7aec;color:#fff}
  `;
  document.head.appendChild(style);

  const div = document.createElement("div");
  div.id = "setup-screen";
  div.innerHTML = `
    <div id="setup-wrap">
      <h2>הזן שמות (ונושא) לשחקנים</h2>
      <label>כמה שחקנים?
        <input id="player-count" type="number" min="2" max="20" value="${Math.max(4, players.length || 12)}">
      </label>
      <div style="margin:8px 0;color:#666;font-size:.9rem">
        טיפ: אם יש לך אובייקט <code>questions</code> – הנושאים יופיעו ברשימה לבחירה. אחרת תוכל להקליד ידנית.
      </div>
      <div id="players-inputs"></div>
      <div id="setup-actions">
        <button class="primary" id="start-btn">התחל משחק</button>
        ${hasCodePlayers ? `<button id="use-code-btn">השתמש בשחקנים מהקוד</button>` : ``}
      </div>
    </div>
  `;
  document.body.appendChild(div);

  const countInput = div.querySelector("#player-count");
  const inputsBox = div.querySelector("#players-inputs");

  function getAvailableTopics() {
    try {
      const topics = Object.keys(window.questions || {});
      return Array.isArray(topics) ? topics : [];
    } catch { return []; }
  }
  const topicsList = getAvailableTopics();

  function drawInputs(count) {
    inputsBox.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const nameId = `p-name-${i}`;
      const topicId = `p-topic-${i}`;
      const topicField = topicsList.length
        ? `<select id="${topicId}">${topicsList.map(t => `<option value="${t}">${t}</option>`).join("")}</select>`
        : `<input id="${topicId}" placeholder="נושא לשחקן ${i+1} (חובה אם אין questions)">`;

      inputsBox.insertAdjacentHTML("beforeend", `
        <div class="row">
          <input id="${nameId}" placeholder="שם שחקן ${i+1}">
          ${topicField}
        </div>
      `);
    }
  }

  countInput.addEventListener("change", () => drawInputs(countInput.valueAsNumber || 12));
  drawInputs(countInput.valueAsNumber || 12);

  div.querySelector("#start-btn").addEventListener("click", () => {
    const count = countInput.valueAsNumber || 12;
    const newPlayers = [];
    for (let i = 0; i < count; i++) {
      const name = (document.getElementById(`p-name-${i}`).value || `שחקן ${i+1}`).trim();
      let topic = (document.getElementById(`p-topic-${i}`)?.value || "").trim();
      // אם אין topics במערכת – חייבים נושא שהוגדר ידנית כדי שהשאלות יעבדו
      if (!window.questions && !topic) {
        alert("אין אובייקט שאלות במערכת. יש להקליד נושא לכל שחקן, אחרת אי אפשר להציג שאלות.");
        return;
      }
      // אם יש topics – ולא נבחר, קח את הראשון
      if (window.questions && !topic) {
        const keys = Object.keys(window.questions);
        topic = keys[0] || "כללי";
      }
      newPlayers.push({
        name,
        topic,
        eliminated: false,
        color: pickColor(i),
        owner: name,
        hasPlayed: false
      });
    }
    players = newPlayers;
    localStorage.setItem("arena_players", JSON.stringify(players));
    document.getElementById("setup-screen").remove();
    afterPlayersReady();
  });

  div.querySelector("#use-code-btn")?.addEventListener("click", () => {
    players = JSON.parse(JSON.stringify(window.players));
    // צבעים/שדות חסרים – נשלים
    players.forEach((p, i) => {
      p.color ||= pickColor(i);
      p.owner ||= p.name;
      p.hasPlayed ||= false;
      p.eliminated ||= false;
    });
    localStorage.setItem("arena_players", JSON.stringify(players));
    document.getElementById("setup-screen").remove();
    afterPlayersReady();
  });

  return true; // הצגנו מסך הגדרות
}

function pickColor(i) {
  const palette = [
    '#FF6B6B','#6BCB77','#4D96FF','#FFD93D','#FFB5E8','#9D4EDD',
    '#00BFA6','#FFA552','#A7C4BC','#6A0572','#00A6FB','#B8B3E9',
    '#4ECDC4','#C7F9CC','#F7B801','#A8DADC','#457B9D','#1D3557',
    '#F28482','#84A59D'
  ];
  return palette[i % palette.length];
}

/* =========================
   לוח המשחק והקרבות – קוד קיים
   ========================= */
function createGrid() {
  const grid = document.getElementById("grid");
  grid.innerHTML = "";
  players.forEach((player, index) => {
    const box = document.createElement("div");
    box.className = "player-box";
    box.id = `player-${index}`;
    box.textContent = player.name;

    if (player.eliminated) box.classList.add("eliminated");

    const bgColor = player.color || "#d2e0f5";
    box.style.backgroundColor = bgColor;

    grid.appendChild(box);
  });
}

function pickRandomBattle() {
  const available = players.filter(p => !p.eliminated);

  if (available.length < 2) {
    showWinner(available[0]);
    return;
  }

  const notPlayed = available.filter(p => !p.hasPlayed);
  let p1, p2;

  if (notPlayed.length >= 2) {
    const shuffled = [...notPlayed].sort(() => Math.random() - 0.5);
    [p1, p2] = [shuffled[0], shuffled[1]];
  } else if (notPlayed.length === 1) {
    const played = available.filter(p => p.hasPlayed);
    p1 = notPlayed[0];
    p2 = played[Math.floor(Math.random() * played.length)];
  } else {
    // כולם שיחקו – איפוס
    players.forEach(p => {
      if (!p.eliminated) p.hasPlayed = false;
    });
    return pickRandomBattle();
  }

  startBattle(p1, p2);
  p1.hasPlayed = true;
  p2.hasPlayed = true;
}

function startBattle(p1, p2) {
  battleSound.play();
  player1 = p1;
  player2 = p2;

  // הודעת נושא הקרב – אם אין topic, נציג "ללא נושא"
  const topicText = (player2.topic ?? "ללא נושא");
  const announcement = document.getElementById("battle-topic-announcement");
  if (announcement) announcement.textContent = `קרב על הנושא: ${topicText}`;

  currentTurn = 1;
  currentQuestionIndex = 0;

  document.getElementById("battle-area").style.display = "block";
  document.getElementById("grid-container").style.display = "none";
  document.getElementById("new-battle-btn").style.display = "none";
  document.getElementById("start-timers-btn").style.display = "inline-block";

  document.getElementById("player1-name").textContent = p1.name;
  document.getElementById("player2-name").textContent = p2.name;
  document.getElementById("p1-name").textContent = p1.name;
  document.getElementById("p2-name").textContent = p2.name;
  document.getElementById("timer1").textContent = "60";
  document.getElementById("timer2").textContent = "60";
  document.getElementById("question-text").textContent = "";
  document.getElementById("big-question-text").textContent = "";
  document.getElementById("question-image").style.display = "none";
}

function startTurn() {
  document.getElementById("p1-name").classList.remove("player-active");
  document.getElementById("p2-name").classList.remove("player-active");

  if (currentTurn === 1) {
    clearInterval(interval2);
    interval1 = setInterval(() => updateTimer("timer1"), 1000);
    document.getElementById("p1-name").classList.add("player-active");
  } else {
    clearInterval(interval1);
    interval2 = setInterval(() => updateTimer("timer2"), 1000);
    document.getElementById("p2-name").classList.add("player-active");
  }
}

function updateTimer(id) {
  const timer = document.getElementById(id);
  let time = parseInt(timer.textContent);
  time--;
  if (time <= 0) {
    timeoutSound.play();
    endBattle(id === "timer1" ? player2 : player1);
    clearInterval(interval1);
    clearInterval(interval2);
  } else {
    timer.textContent = time;
  }
}

function updateQuestion() {
  const topic = player2.topic;
  const questionList = (window.questions && window.questions[topic]) || [];
  if (!questionList.length) {
    // אין שאלות לנושא – נציג הודעה במקום להפיל את המשחק
    document.getElementById("question-text").textContent = "אין שאלות לנושא זה.";
    document.getElementById("big-question-text").textContent = "";
    document.getElementById("question-image").style.display = "none";
    return;
  }

  const questionObj = questionList[currentQuestionIndex % questionList.length];

  document.getElementById("question-text").textContent = questionObj.question || "";
  document.getElementById("big-question-text").textContent = questionObj.question || "";

  const questionImage = document.getElementById("question-image");
  if (questionObj.image) {
    questionImage.src = questionObj.image;
    questionImage.style.display = "block";
  } else {
    questionImage.style.display = "none";
  }
}

function showAnswer() {
  const list = (window.questions && window.questions[player2.topic]) || [];
  const qObj = list.length ? list[(currentQuestionIndex - 1) % list.length] : null;

  const questionText = document.getElementById("question-text");
  const questionImage = document.getElementById("question-image");

  if (qObj?.answer) {
    questionText.textContent = qObj.answer;
  } else {
    questionText.textContent = "";
  }

  if (qObj?.answerImage) {
    questionImage.src = qObj.answerImage;
    questionImage.style.display = "block";
  } else {
    questionImage.style.display = "none";
  }
}

function markCorrect() {
  correctSound.play();
  clearInterval(currentTurn === 1 ? interval1 : interval2);
  currentTurn = 3 - currentTurn;
  currentQuestionIndex++;
  showAnswer(); // הצגת תשובה
  setTimeout(() => {
    updateQuestion();
    startTurn();
  }, 2500);
}

function markWrong() {
  wrongSound.play();
  currentQuestionIndex++;
  showAnswer(); // הצגת תשובה
  setTimeout(() => {
    updateQuestion();
  }, 2500);
}

function endBattle(winner) {
  battleSound.pause();
  battleSound.currentTime = 0;

  const loser = winner === player1 ? player2 : player1;
  loser.eliminated = true;

  const loserOwner = loser.owner || loser.name;
  const winnerOwner = winner.owner || winner.name;

  // העברת בעלות על משבצות
  players.forEach(p => {
    if ((p.owner || p.name) === loserOwner) {
      p.owner = winnerOwner;
      p.color = winner.color || generateRandomColor();
    }
  });

  // עדכון נושא רק אם player2 ניצח
  if (winner === player2) {
    player2.topic = player1.topic;
  }

  winner.owner = winnerOwner;
  winner.color = winner.color || generateRandomColor();

  createGrid();
  document.getElementById("grid-container").style.display = "block";
  document.getElementById("grid").scrollIntoView({ behavior: "smooth" });
  document.getElementById("battle-area").style.display = "none";
  document.getElementById("new-battle-btn").style.display = "block";
  document.getElementById("big-question-text").textContent = `${winner.name} ניצח את ${loser.name}!`;
  document.getElementById("p1-name").classList.remove("player-active");
  document.getElementById("p2-name").classList.remove("player-active");

  const remaining = players.filter(p => !p.eliminated);
  if (remaining.length === 1) showWinner(remaining[0]);
}

function showWinner(winner) {
  document.getElementById("big-question-text").textContent = `${winner.name} הוא המנצח הגדול של הזירה! 🏆`;
  document.getElementById("battle-area").style.display = "none";
  document.getElementById("grid-container").style.display = "block";
  document.getElementById("new-battle-btn").style.display = "none";
  createGrid();

  clapSound.play();

  confetti?.({
    particleCount: 150,
    spread: 80,
    origin: { y: 0.6 }
  });
}

function generateRandomColor() {
  return `#${Math.floor(Math.random()*16777215).toString(16)}`;
}

/* =========================
   אתחול – נטען שחקנים ואז נציג לוח/מסך פתיחה
   ========================= */
function afterPlayersReady() {
  // לוודא שדות חובה
  players.forEach((p, i) => {
    p.name ||= `שחקן ${i+1}`;
    p.color ||= pickColor(i);
    p.owner ||= p.name;
    p.hasPlayed ||= false;
    p.eliminated ||= false;
  });

  createGrid();
  document.getElementById("battle-area").style.display = "none";
  document.getElementById("grid-container").style.display = "block";
  document.getElementById("new-battle-btn").style.display = "none";
}

window.onload = () => {
  //localStorage.removeItem("arena_players"); // תמיד יפתח במסך בחירה

  clapSound = new Audio("https://www.soundjay.com/human/applause-8.mp3");
  document.getElementById("reset-players-btn")?.addEventListener("click", () => {
  // איפוס הרשימה השמורה בלבד
  localStorage.removeItem("arena_players");

  // עצירת טיימרים אם צריך וסגירת אזור קרב
  clearInterval(interval1);
  clearInterval(interval2);
  document.getElementById("battle-area").style.display = "none";
  document.getElementById("grid-container").style.display = "block";

  // פתיחת מסך הבחירה מחדש
  renderSetupIfNeeded(); // ייצור את המסך כי אין יותר שמירה בלוקל
});

  // מאזינים לכפתורים הקיימים במסך
  document.getElementById("start-game-btn")?.addEventListener("click", () => {
    clapSound.play().then(() => {
      clapSound.pause();
      clapSound.currentTime = 0;
    });
    document.getElementById("start-screen").style.display = "none";
    pickRandomBattle();
  });

  document.getElementById("start-timers-btn")?.addEventListener("click", () => {
    document.getElementById("start-timers-btn").style.display = "none";
    updateQuestion();
    startTurn();
  });

  document.getElementById("new-battle-btn")?.addEventListener("click", pickRandomBattle);

  // אם צריך – הצג מסך הגדרות. אחרת – טען מה-localStorage/קוד.
  const showedSetup = renderSetupIfNeeded();
  if (!showedSetup) {
    // כבר יש שחקנים
    afterPlayersReady();
  }
};
