// ホーム・シラバスの地図・ステージ・復習。
import { h, icon, stars, externalLink, badgeBases, badgeImg, mascotLine, characterImg, clear } from '../ui.js';
import { levelFromXp, currentStreak, MASTERY_LABEL } from '../lib/scoring.js';
import { examStatus, formatExamDate } from '../lib/examdate.js';
import { dateKey, dayNumber, upcoming } from '../lib/srs.js';
import { nodeProgress, todayReviewPlan, suggestStage } from '../lib/progress.js';
import { moreIds, REVIEW_DAILY_LIMIT, REVIEW_SESSION_SIZE } from '../lib/review.js';
import { pickQuestions, challengeName } from '../lib/quiz.js';
import { dailyProgress } from '../lib/daily.js';
import { formatStudyTime } from '../lib/studytime.js';
import { laterCount } from '../lib/later.js';
import { dochiPairs } from './dochi.js';
import { forecastCard } from './forecast.js';
import { nextGoals } from '../lib/goals.js';
import { mapLayout, mapBands, normalizeMapView } from '../lib/maplayout.js';
import { homeMascot } from '../lib/characters.js';
import { analyze, homeWeakCard, wrongQuestions, oftenWrong, OFTEN_SOLVE_MAX } from '../lib/weakness.js';
import { badgeDefs, badgeImageUrl } from '../lib/badges.js';
import { startSession } from './play.js';
import { bossPlace, bossState, availableBosses, bossName, bossArt, openBoss, BOSS_TEXT } from './boss.js';
import { trueBossPlace } from './trueboss.js';
import { curseLayer, liftCurse } from './curse.js';
import { trueBossCursed, trueBossCurseToLift, markCurseLifted, trueBossAwakenToShow, trueBossAwakenRecordOnly, markAwakened } from '../lib/trueboss.js';
import { trueBossImageUrl } from './trueboss.js';
import { runAwakening, prefersReducedMotion } from './awaken.js';
import { cardBody } from './cards.js';
import { installHint } from '../lib/install.js';
import { rememberTapOrigin } from '../lib/transition.js';

export function masteryChip(level) {
  return h('span', { class: 'chip m-' + level, text: MASTERY_LABEL[level] });
}

function stageSpec(app, stage, small) {
  const pool = small ? small.questions : stage.questions;
  return {
    mode: 'stage',
    title: small ? small.name : stage.name,
    stageKey: stage.key,
    small: !!small,
    backHash: '#/stage/' + encodeURIComponent(stage.key),
    pick: (a) => pickQuestions(pool, a.state.qstats, a.config.stage && a.config.stage.size ? a.config.stage.size : 10, a.rng),
  };
}

/** 苦手の分析の「ここを解く」。分析の単位（小項目、または章）の問題で、未回答→前回まちがえた→前回正解の順に出す。 */
export function weakSpec(app, unit, backHash) {
  const size = app.config.stage && app.config.stage.size ? app.config.stage.size : 10;
  return {
    mode: 'stage',
    title: unit.name,
    stageKey: unit.stage.key,
    small: unit.partial, // 章の一部だけのときは、章の星を付けない
    backHash: backHash || '#/home',
    pick: (a) => pickQuestions(unit.questions, a.state.qstats, size, a.rng),
  };
}

/** 「すべての分野」の「まちがえた問題を解く」。その分野で最後に間違えた問題だけで出題する（出す時点の記録で選ぶ）。章の一部だけなので星は付けない。 */
export function wrongSpec(app, unit, backHash) {
  const size = app.config.stage && app.config.stage.size ? app.config.stage.size : 10;
  return {
    mode: 'stage',
    title: unit.name + '（まちがえた問題）',
    stageKey: unit.stage.key,
    small: true,
    backHash: backHash || '#/weak',
    pick: (a) => pickQuestions(wrongQuestions(unit, a.state.qstats), a.state.qstats, size, a.rng),
  };
}

/** ホームの「苦手の分析」カード。苦手の分野を押すと、その分野の「まちがえた問題を解く」（0問なら分析の行）へ。 */
export function weakHomeCard(app) {
  const card = h('div', { class: 'card weak-home', 'data-home-weak': '1' }, h('h2', { text: '苦手の分析' }));
  const hw = homeWeakCard(analyze(app.data.tree, app.state.qstats));
  if (hw.kind === 'weak') {
    hw.items.forEach((s) => {
      const wrong = wrongQuestions(s.unit, app.state.qstats).length;
      const p = s.unit.path;
      const crumb = p.length >= 3 ? p[1] : p[0];
      card.appendChild(h('button', {
        class: 'weak-home-item', type: 'button', 'data-home-weak-item': s.unit.key,
        'aria-label': s.unit.name + '、正答率' + s.percent + '%。' + (wrong ? 'まちがえた問題' + wrong + '問を解く' : '分析で見る'),
        onClick: () => (wrong ? startSession(app, wrongSpec(app, s.unit, '#/home')) : app.go('#/weak/' + encodeURIComponent(s.unit.key))),
      },
        h('span', { class: 'weak-home-top' },
          h('span', { class: 'row-main' }, h('strong', { text: s.unit.name }), h('span', { class: 'small muted', text: (crumb === s.unit.name ? p[0] : crumb) })),
          h('strong', { class: 'weak-rate', text: s.percent + '%' })),
        h('span', { class: 'weak-home-go', text: (wrong ? 'まちがえた問題を解く（' + wrong + '問）' : '分析で見る') + ' ›' })));
    });
  } else if (hw.kind === 'clear') {
    card.appendChild(h('p', { class: 'muted', text: '苦手と言える所は、いまのところありません。' }));
  } else {
    card.appendChild(h('p', { class: 'muted', text: '問題を解くと、苦手な分野がここに出ます' }));
  }
  const often = oftenWrong(app.data.questions, app.state.qstats).length;
  if (often) {
    card.appendChild(h('button', { class: 'weak-home-often', type: 'button', 'data-home-often': String(often), onClick: () => app.go('#/weak/often') },
      h('span', { class: 'row-main' }, h('strong', { text: 'よく間違える問題 ' + often + '問' }), h('span', { class: 'small muted', text: '2回以上解いて、半分以上まちがえた問題' })),
      h('span', { class: 'basics-entry-arrow', 'aria-hidden': 'true', text: '›' })));
  }
  card.appendChild(h('button', { class: 'btn small-btn', type: 'button', 'data-home-weak-see': '1', onClick: () => app.go('#/weak') }, '分析を見る'));
  return card;
}

/** 「よく間違える問題を解く」。割合の高い順に上から OFTEN_SOLVE_MAX 問（要件定義書 §6-4）。章の星は付けない。 */
export function oftenSpec(app, backHash) {
  return {
    mode: 'stage',
    title: 'よく間違える問題',
    small: true,
    backHash: backHash || '#/weak',
    pick: (a) => oftenWrong(a.data.questions, a.state.qstats).slice(0, OFTEN_SOLVE_MAX).map((x) => x.q),
  };
}

/** 今日の復習。more=true は「もっと復習する」（今日の枠を使い切ったあと、残りの先頭から同じ苦手な順に出す）。 */
function reviewSpec(app, more = false) {
  return {
    mode: 'review',
    title: more ? 'もっと復習する' : '今日の復習',
    backHash: '#/review',
    pick: (a) => {
      const plan = todayReviewPlan(a.state, a.data.questionById, new Date());
      return (more ? moreIds(plan) : plan.ids.slice(0, REVIEW_SESSION_SIZE)).map((id) => a.data.questionById.get(id));
    },
  };
}

/** あふれの一言（ホーム・復習で同じ文）。 */
function reviewOverNote(over) {
  return h('p', { class: 'small muted review-over', 'data-review-over': '1', text: 'ほかに' + over + '問が待っています（苦手な問題から出しています）' });
}

function challengeSpec(app) {
  return {
    mode: 'challenge',
    title: challengeName(app.config),
    backHash: '#/home',
    pick: (a) => pickQuestions(a.data.questions, a.state.qstats, (a.config.challenge && a.config.challenge.questions) || 10, a.rng),
  };
}

/** 次の目標を始める。始められない目標のときは、ホームに戻るだけ。 */
export function startGoal(app, goal) {
  const a = (goal && goal.action) || {};
  if (a.kind === 'stage') {
    const st = app.data.tree.byKey.get(a.key);
    if (st && st.questions.length) return startSession(app, stageSpec(app, st));
  } else if (a.kind === 'challenge') {
    return startSession(app, challengeSpec(app));
  } else if (a.kind === 'exam') {
    return app.go('#/exam');
  } else if (a.kind === 'dochi') {
    return app.go('#/dochi');
  } else if (a.kind === 'boss') {
    return app.go('#/review'); // 章のボスの一覧がある画面
  } else if (a.kind === 'study') {
    const st = suggestStage(app.data.tree.stages, app.state.qstats);
    if (st) return startSession(app, stageSpec(app, st));
  }
  return app.go('#/home');
}

function dailyCard(state, todayKey) {
  const dp = dailyProgress(state, todayKey);
  return h('div', { class: 'card daily' + (dp.done ? ' done' : '') },
    h('div', { class: 'row-line daily-head' }, h('strong', { text: '今日の目標' }), h('span', { class: 'small muted', text: dp.answered + ' / ' + dp.goal + ' 問' })),
    h('div', { class: 'progress', role: 'progressbar', 'aria-label': '今日の目標', 'aria-valuemin': '0', 'aria-valuemax': String(dp.goal), 'aria-valuenow': String(Math.min(dp.answered, dp.goal)) }, h('div', { class: 'progress-fill', style: { width: Math.round(dp.ratio * 100) + '%' } })),
    h('p', { class: 'small muted daily-note', text: dp.done ? '今日の目標を達成しました！' : 'あと ' + dp.remaining + ' 問' }));
}

// 「次の目標」がバッジのとき、その絵を小さく出す。絵が無い・読み込めないときは何も出さない。
function goalArt(g) {
  const url = badgeImageUrl(g.art, badgeBases());
  return url ? badgeImg(url, 'goal-badge-img', null) : null;
}

export function renderHome(app) {
  const { config, state, data } = app;
  const now = new Date();
  const root = h('section', { class: 'view home' });
  // ボタンはブラウザがインストールできると知らせてきたときだけ出す（app.js の beforeinstallprompt）。
  // Android で、まだ知らせが来ていないときは、メニューから入れようとして断られないよう案内だけ出す（lib/install.js）
  const hint = installHint({
    prompt: !!app.installPrompt,
    userAgent: navigator.userAgent,
    standalone: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches),
  });
  if (hint === 'wait') {
    root.appendChild(h('div', { class: 'card', 'data-install-wait': '1' },
      h('p', { text: 'アプリとして入れるボタンは、少し使うとここに出ます。' }),
      h('p', { class: 'small muted', text: 'Chrome のメニューの「ホーム画面に追加」からは入れられません（同じ場所にほかの資格アプリがあるため）。すでに入れてあるなら、ホーム画面のアイコンから開いてください。' })));
  }
  if (hint === 'button') {
    const btn = h('button', { class: 'btn primary', type: 'button', text: 'アプリとしてインストール' });
    btn.addEventListener('click', async () => {
      const p = app.installPrompt;
      if (!p) return;
      btn.disabled = true;
      try {
        await p.prompt();
        await p.userChoice;
      } catch (e) { /* 断られた・失敗したときはボタンを戻す */ }
      app.installPrompt = null;
      app.go('#/home');
    });
    root.appendChild(h('div', { class: 'card' }, h('p', { text: 'ホーム画面から開けるアプリとして入れられます。' }), btn));
  }
  const exam = examStatus(state.settings, now);
  const left = exam.days;
  const lv = levelFromXp(state.xp);
  const streak = currentStreak(state.streak, dateKey(now));
  const plan = todayReviewPlan(state, data.questionById, now);
  const due = plan.ids.length; // 上限（60問）を当てた数
  const mascot = homeMascot(state, now);

  root.appendChild(h('header', { class: 'hero' },
    h('p', { class: 'hero-name', text: config.name }),
    config.subtitle ? h('p', { class: 'hero-subtitle small', text: config.subtitle }) : null,
    // 科目のあるアプリ（中小企業診断士など）だけ。ほかの科目に替える入口
    app.subject ? h('button', { class: 'btn small-btn subject-switch', type: 'button', 'data-subject-switch': '1', onClick: () => app.go('#/subjects') }, '科目をかえる') : null,
    left === null ? null
      : left > 0 ? h('p', { class: 'countdown' }, '受験まで あと ', h('strong', { class: 'days', text: String(left) }), ' 日')
      : left === 0 ? h('p', { class: 'countdown' }, h('strong', { text: '今日が受験日です。' }))
      : h('p', { class: 'countdown' }, '受験日（' + formatExamDate(exam.date) + '）は過ぎました'),
    exam.date ? h('p', { class: 'small', text: '受験日 ' + formatExamDate(exam.date) }) : null,
    mascotLine(mascot.art, mascot.text, 'home-mascot')));
  if (exam.kind === 'past') {
    root.appendChild(h('div', { class: 'card exam-past', 'data-exam-past': '1' },
      h('p', {}, h('strong', { text: '受験日を過ぎました。' }), '次の受験日を設定しますか？'),
      h('button', { class: 'btn primary', type: 'button', onClick: () => app.go('#/settings') }, '受験日を設定する')));
  }

  const prog = h('div', { class: 'card status' },
    h('div', { class: 'lv-row' },
      h('div', {}, h('span', { class: 'small muted', text: 'レベル' }), h('strong', { class: 'lv', text: 'Lv ' + lv.level })),
      h('div', { class: 'streak', title: '連続日数' }, icon('flame', streak ? 'on' : 'off'), h('strong', { text: streak + ' 日連続' }))),
    h('div', { class: 'progress', role: 'progressbar', 'aria-label': '次のレベルまで', 'aria-valuemin': '0', 'aria-valuemax': String(lv.need), 'aria-valuenow': String(lv.into) }, h('div', { class: 'progress-fill', style: { width: Math.round(lv.progress * 100) + '%' } })),
    h('p', { class: 'small muted', text: 'XP ' + state.xp + '（次のレベルまで あと ' + (lv.need - lv.into) + '）' }),
    h('button', { class: 'link-btn study-time', type: 'button', 'data-study-time': '1', 'aria-label': '総学習時間 ' + formatStudyTime(state.studySeconds) + '。押すと日ごと・週ごとの振り返りを開きます', onClick: () => app.go('#/study') }, '総学習時間 ' + formatStudyTime(state.studySeconds) + '　振り返る ›'));
  root.appendChild(prog);

  if (!data.questions.length) {
    root.appendChild(h('div', { class: 'card empty' },
      h('h2', { text: '問題を準備中です' }),
      h('p', { text: 'いま用意している最中です。できあがると、ここから学習を始められます。' }),
      data.concepts.length ? h('button', { class: 'btn primary', type: 'button', onClick: () => app.go('#/cards') }, '用語カードを見る') : null));
  } else {
    root.appendChild(forecastCard(app));
    root.appendChild(dailyCard(state, dateKey(now)));
    const next = suggestStage(data.tree.stages, state.qstats);
    if (due > 0) {
      root.appendChild(h('button', { class: 'btn primary big cta', type: 'button', onClick: () => startSession(app, reviewSpec(app)) }, '今日の復習 ', h('span', { class: 'badge-count', text: due + '問' })));
      if (plan.over > 0) root.appendChild(reviewOverNote(plan.over));
    } else if (plan.finished) {
      // 今日の枠（60問）を終えた。続けたい人だけ、残りを同じ順で出せる
      root.appendChild(h('div', { class: 'card done-today', 'data-review-finished': '1' },
        h('p', {}, '今日の復習の ', h('strong', { text: REVIEW_DAILY_LIMIT + '問' }), ' を終えました。'),
        reviewOverNote(plan.over),
        h('button', { class: 'btn', type: 'button', 'data-review-more': '1', onClick: () => startSession(app, reviewSpec(app, true)) }, 'もっと復習する' + (plan.rest.length > REVIEW_SESSION_SIZE ? '（まず' + REVIEW_SESSION_SIZE + '問）' : ''))));
    } else {
      root.appendChild(h('div', { class: 'card done-today' }, h('p', {}, '今日の復習は ', h('strong', { text: '0件' }), ' です。')));
    }
    if (next) {
      const p = nodeProgress(next, state.qstats);
      root.appendChild(h('button', { class: 'btn ' + (due > 0 ? '' : 'primary') + ' big cta', type: 'button', onClick: (e) => { rememberTapOrigin(e); app.go('#/stage/' + encodeURIComponent(next.key)); } },
        h('span', { class: 'cta-sub small', text: p.answered ? 'つづきから' : '次のステージ' }), h('span', { text: next.name })));
    }
    root.appendChild(h('div', { class: 'grid2' },
      h('button', { class: 'btn big tile', type: 'button', onClick: () => startSession(app, challengeSpec(app)) }, h('strong', { text: challengeName(app.config) }), h('span', { class: 'small muted', text: '本番のペースで' })),
      h('button', { class: 'btn big tile', type: 'button', onClick: () => app.go('#/exam') }, h('strong', { text: '模擬試験' }), h('span', { class: 'small muted', text: (app.config.exam ? app.config.exam.questions + '問・' + app.config.exam.minutes + '分' : '') }))));
    // 似た2つの語の早押し。40秒チャレンジの近く（出せる組があるときだけ）
    if (dochiPairs(app).length) {
      root.appendChild(h('button', { class: 'btn big tile dochi-tile', type: 'button', 'data-home-dochi': '1', onClick: () => app.go('#/dochi') },
        h('strong', { text: 'どっち？早押し' }), h('span', { class: 'small muted', text: '似た2つの語を早押しで見分ける' })));
    }

    const goals = nextGoals(data.tree, badgeDefs(data.tree, config), state, dateKey(now), 3);
    if (goals.length) {
      const gbox = h('div', { class: 'card next-goals' }, h('h2', { text: '次の目標' }));
      goals.forEach((g) => gbox.appendChild(h('button', { class: 'goal-row', type: 'button', onClick: () => startGoal(app, g) },
        h('span', { class: 'goal-head' },
          goalArt(g),
          h('span', { class: 'goal-text' }, h('strong', { text: g.title }), h('span', { class: 'small muted', text: g.remainText + '（' + g.label + '）' }))),
        h('div', { class: 'progress', role: 'progressbar', 'aria-label': g.title + ' までの進み具合', 'aria-valuemin': '0', 'aria-valuemax': String(g.max), 'aria-valuenow': String(g.cur) }, h('div', { class: 'progress-fill', style: { width: Math.round(g.ratio * 100) + '%' } })))));
      root.appendChild(gbox);
    }

    // 苦手の分析の入口（要件定義書 §6-4）。いつも置く。いちばん苦手な2分野と、分析の画面への入口
    root.appendChild(weakHomeCard(app));

    const untouched = data.tree.stages.filter((s) => s.questions.length && nodeProgress(s, state.qstats).level === 'none');
    const unready = data.tree.stages.filter((s) => !s.questions.length).length;
    const box = h('div', { class: 'card' }, h('h2', { text: '未着手の範囲' }));
    if (untouched.length) {
      const ul = h('ul', { class: 'plain link-list' });
      untouched.slice(0, 5).forEach((s) => ul.appendChild(h('li', {}, h('button', { class: 'link-btn', type: 'button', onClick: (e) => { rememberTapOrigin(e); app.go('#/stage/' + encodeURIComponent(s.key)); } }, s.path[0] + ' › ' + s.name))));
      box.appendChild(ul);
      if (untouched.length > 5) box.appendChild(h('p', { class: 'small muted', text: 'ほか ' + (untouched.length - 5) + ' ステージ（「地図」で全部見られます）' }));
    } else {
      box.appendChild(h('p', { text: '問題のあるステージは、すべて手をつけました。' }));
    }
    if (unready) box.appendChild(h('p', { class: 'small muted', text: '問題を準備中のステージ: ' + unready + ' 件' }));
    root.appendChild(box);
  }

  const foot = h('p', { class: 'small muted foot' });
  if (config.officialUrl) foot.appendChild(externalLink(config.officialUrl, '公式の例題・試験情報（外部サイト）'));
  root.appendChild(foot);
  if (!app.storage.persistent) root.appendChild(h('p', { class: 'note', text: 'この端末では学習記録を保存できません。アプリを閉じると記録が消えます。' }));
  return root;
}

// ---- 地図（シラバスの木） ----
// 冒険の地図（下が最初の章、上へ進む）と、これまでの一覧を切り替えられる。どちらを選んだかは settings.mapView に保存する。
// 道と印の位置は lib/maplayout.js。背景の絵は config.json の mapImage（無ければテーマ色のグラデーション）。要件定義書 §6「冒険の地図」。
export function renderMap(app) {
  const { data, state } = app;
  const root = h('section', { class: 'view map' }, h('h1', { text: 'シラバスの地図' }));
  if (!data.tree.roots.length) {
    root.appendChild(h('div', { class: 'empty' }, h('p', { text: 'シラバスを準備中です。' })));
    return root;
  }
  const btns = {};
  const choose = (mode) => {
    state.settings.mapView = mode;
    app.commit();
    draw(true);
  };
  const sw = h('div', { class: 'map-switch', role: 'group', 'aria-label': '地図の表示' },
    btns.map = h('button', { class: 'map-switch-btn', type: 'button', onClick: () => choose('map') }, '冒険の地図'),
    btns.list = h('button', { class: 'map-switch-btn', type: 'button', onClick: () => choose('list') }, '一覧で見る'));
  root.appendChild(sw);
  root.appendChild(h('p', { class: 'small muted', text: '色は「最後に解いたとき正解だった問題の割合」。ステージを選ぶと出題されます。' }));
  // 真ボスが初めて現れる演出（要件定義書 §3-9『出現の演出』）: 出すのは1回だけ。出したと先に記録してから演出する（途中で離れても繰り返さない）。
  // すでに真ボスを倒したことがある人には出さず、見たことにだけする。演出を見るまで、入口は地図にも復習の画面にも出さない（trueBossPlace が null を返す）
  const awaken = trueBossAwakenToShow(app.config, state, data.tree.stages);
  if (awaken || trueBossAwakenRecordOnly(app.config, state)) { markAwakened(state); app.commit(); }
  const tbPlace = trueBossPlace(app, '#/map'); // 真ボスの入口（真ボスを出すアプリだけ。要件定義書 §3-9）
  if (tbPlace) root.appendChild(tbPlace);
  const awakenCtl = awaken && tbPlace ? { board: null, layer: null, place: tbPlace, root, used: false } : null;
  if (awakenCtl) tbPlace.classList.add('awaken-wait'); // 演出の最後まで隠す（場所は空けたまま。画面がずれない）
  const body = h('div', { class: 'map-body' });
  root.appendChild(body);
  function draw(toggled) {
    const mode = normalizeMapView(state.settings.mapView);
    for (const k of ['map', 'list']) {
      btns[k].setAttribute('aria-pressed', k === mode ? 'true' : 'false');
      btns[k].classList.toggle('on', k === mode);
    }
    clear(body);
    if (mode === 'list') {
      body.appendChild(mapList(app));
      if (toggled) window.scrollTo(0, 0);
    } else {
      const adv = mapAdventure(app, awakenCtl);
      body.appendChild(adv.board);
      // 画面に付いたあと（app.js が先頭へ戻したあと）に、いまいる章が見える位置へ動かす
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!adv.board.isConnected) return;
        const target = adv.here || adv.board;
        target.scrollIntoView({ block: adv.here ? 'center' : 'end' });
      }));
    }
  }
  draw(false);
  if (awakenCtl) runAwakening(awakenCtl, { app, imageUrl: trueBossImageUrl(1), reduced: prefersReducedMotion() });
  return root;
}

function mapList(app) {
  const { data, state } = app;
  const box = h('div', { class: 'map-list' });
  for (const major of data.tree.roots) {
    const mp = nodeProgress(major, state.qstats);
    const det = h('details', { class: 'major', open: major === data.tree.roots[0] ? true : null },
      h('summary', {}, h('span', { class: 'sum-name', text: major.name }), masteryChip(mp.level), h('span', { class: 'small muted', text: mp.answered + '/' + mp.total + '問' })));
    for (const st of major.children) det.appendChild(stageRow(app, st));
    box.appendChild(det);
  }
  return box;
}

function stageSub(st, p) {
  const cards = st.concepts.length ? '・カード' + st.concepts.length : '';
  return p.total ? p.answered + '/' + p.total + '問' + cards : '問題は準備中' + cards;
}

function mapAdventure(app, awakenCtl) {
  const { data, state, config } = app;
  const roots = data.tree.roots;
  const lay = mapLayout(roots.map((r) => ({ count: r.children.length })), config.mapChapterHeight); // 1章に絵が1枚あるアプリは、1章を絵1枚ぶんの高さにする
  const flat = [];
  for (const r of roots) for (const st of r.children) flat.push(st);
  const here = suggestStage(data.tree.stages, state.qstats);
  const board = h('div', { class: 'map-board' });
  board.style.setProperty('--map-h', String(lay.height));
  // 章ごとの絵（config.mapImages）があればそれを章の帯に敷く。無い・数が合わないときは1枚の絵（mapImage）
  const bands = mapBands(lay, config.mapImages);
  if (bands.length) {
    for (const b of bands) {
      const img = h('img', { class: 'map-bg map-band', src: b.src, alt: '', 'aria-hidden': 'true', decoding: 'async', draggable: 'false' });
      img.style.setProperty('--top', String(b.top));
      img.style.setProperty('--bh', String(b.height));
      img.style.setProperty('--blend', String(b.blend));
      img.addEventListener('error', () => img.remove());
      board.appendChild(img);
    }
  } else if (typeof config.mapImage === 'string' && config.mapImage) {
    const img = h('img', { class: 'map-bg', src: config.mapImage, alt: '', 'aria-hidden': 'true', decoding: 'async', draggable: 'false' });
    img.addEventListener('error', () => img.remove());
    board.appendChild(img);
  }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'map-road');
  svg.setAttribute('viewBox', lay.viewBox);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const cls of ['map-road-band', 'map-road-line']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', lay.path);
    svg.appendChild(p);
  }
  if (lay.path) board.appendChild(svg);
  // 呪われた地図（要件定義書 §3-9）: 真ボスが現れてから一度も倒していない間は、絵を暗く・彩度を落とし、もや・霧・粒・稲光を重ねる。倒したあとの最初の1回だけ、呪いが晴れる演出
  const cursed = trueBossCursed(config, state, data.tree.stages);
  const lifting = !cursed && trueBossCurseToLift(config, state);
  if (cursed || lifting) {
    const layer = curseLayer();
    // 現れる演出の最初の1回（動きを減らす設定でないとき）: 平和な地図のまま始め、演出が cursed を付けて呪われた地図に変える（層は rising で透明から浮かぶ）
    const awakening = cursed && !!awakenCtl && !awakenCtl.used && !prefersReducedMotion();
    if (awakening) { awakenCtl.used = true; awakenCtl.board = board; awakenCtl.layer = layer; layer.classList.add('rising'); }
    if (!awakening) board.classList.add('cursed');
    board.appendChild(layer); // 絵・道の上、ステージの印（あとから足す）の下
    if (lifting) {
      markCurseLifted(state); // 出したと先に記録する（途中で離れても、繰り返さない）
      app.commit();
      liftCurse(board, layer);
    }
  }

  for (const lb of lay.labels) {
    const major = roots[lb.group];
    const mp = nodeProgress(major, state.qstats);
    const row = h('h2', { class: 'map-major-row' },
      h('span', { class: 'map-major' }, h('strong', { text: major.name }), h('span', { class: 'map-major-meta' }, masteryChip(mp.level), h('span', { class: 'small', text: mp.answered + '/' + mp.total + '問' }))));
    row.style.setProperty('--y', String(lb.y));
    board.appendChild(row);
  }

  let hereBtn = null;
  for (const n of lay.nodes) {
    const st = flat[n.index];
    const p = nodeProgress(st, state.qstats);
    const rec = state.stages[st.key];
    const star = rec ? rec.stars : 0;
    const isHere = !!here && here.key === st.key;
    const go = (e) => { rememberTapOrigin(e, true); app.go('#/stage/' + encodeURIComponent(st.key)); };
    const dot = h('button', {
      class: 'map-dot m-border-' + p.level, type: 'button', onClick: go,
      'aria-label': (n.index + 1) + '. ' + st.name + '、星' + star + '、' + MASTERY_LABEL[p.level] + '、' + stageSub(st, p) + (isHere ? '、次に解く章' : ''),
      'aria-current': isHere ? 'step' : null,
    }, h('span', { class: 'map-num', 'aria-hidden': 'true', text: String(n.index + 1) }));
    const name = h('div', { class: 'map-name', onClick: go },
      h('strong', { text: st.name }),
      h('span', { class: 'small muted', text: stageSub(st, p) }),
      h('span', { class: 'map-meta' }, stars(star), masteryChip(p.level), bossChip(app, st)));
    const bossOn = bossState(app, st).info.available; // ボスが出ている章は、丸を闇と炎で目立たせる（2026-10-12 先生）
    const node = h('div', { class: 'map-node side-' + n.side + (isHere ? ' here' : '') + (bossOn ? ' boss-on' : '') }, bossOn ? h('span', { class: 'map-flame', 'aria-hidden': 'true' }) : null, dot, name);
    node.style.setProperty('--x', String(Math.round(n.x * 10000) / 100));
    node.style.setProperty('--y', String(n.y));
    node.style.setProperty('--i', String(n.index));
    if (isHere) {
      const sunny = characterImg('shiba-cheer', 'map-sunny');
      if (sunny) node.appendChild(sunny);
      hereBtn = dot;
    }
    board.appendChild(node);
  }
  return { board, here: hereBtn };
}

function stageRow(app, st) {
  const p = nodeProgress(st, app.state.qstats);
  const rec = app.state.stages[st.key];
  return h('button', { class: 'stage-row m-border-' + p.level, type: 'button', onClick: (e) => { rememberTapOrigin(e, true); app.go('#/stage/' + encodeURIComponent(st.key)); } },
    h('span', { class: 'row-main' }, h('strong', { text: st.name }), h('span', { class: 'small muted', text: stageSub(st, p) })),
    stars(rec ? rec.stars : 0), bossChip(app, st), masteryChip(p.level));
}

/** 章のボスが現れているときだけの目印（地図・一覧）。 */
function bossChip(app, st) {
  return bossState(app, st).info.available ? h('span', { class: 'chip boss-chip', 'data-boss-chip': '1', text: 'ボス出現' }) : null;
}

// ---- ステージ ----
export function renderStage(app, key) {
  const st = app.data.tree.byKey.get(key);
  const root = h('section', { class: 'view stage' });
  root.appendChild(h('button', { class: 'btn ghost back', type: 'button', onClick: () => app.go('#/map') }, '← 地図へ'));
  if (!st || st.depth !== 1) {
    root.appendChild(h('div', { class: 'empty' }, h('p', { text: 'このステージは見つかりません。' })));
    return root;
  }
  const p = nodeProgress(st, app.state.qstats);
  const rec = app.state.stages[st.key];
  root.appendChild(h('p', { class: 'crumb small muted', text: st.path[0] }));
  root.appendChild(h('h1', { text: st.name }));
  root.appendChild(h('div', { class: 'row-line' }, stars(rec ? rec.stars : 0), masteryChip(p.level), h('span', { class: 'small muted', text: p.total + '問・カード' + st.concepts.length + '枚' })));
  if (p.total) {
    const size = Math.min(p.total, (app.config.stage && app.config.stage.size) || 10);
    root.appendChild(h('button', { class: 'btn primary big', type: 'button', onClick: () => startSession(app, stageSpec(app, st)) }, 'このステージに挑戦（' + size + '問）'));
    root.appendChild(h('p', { class: 'small muted', text: '未回答の問題→前回まちがえた問題→前回正解した問題の順に出ます。6割正解で星1、8割で星2、9割以上で星3。' }));
  } else {
    root.appendChild(h('div', { class: 'empty' }, h('p', { text: 'このステージの問題は準備中です。' })));
  }
  // 章のボス（最後に間違えた問題が3〜5問たまると現れる。数は章と撃破の回数で決まり、画面には出さない。要件定義書 §3-7）
  if (p.total) root.appendChild(bossPlace(app, st, '#/stage/' + encodeURIComponent(st.key)));
  if (st.children.length) {
    const box = h('div', { class: 'card' }, h('h2', { text: '小項目' }));
    for (const sm of st.children) {
      const sp = nodeProgress(sm, app.state.qstats);
      box.appendChild(h('div', { class: 'small-row' },
        h('span', { class: 'row-main' }, h('strong', { text: sm.name }), h('span', { class: 'small muted', text: sp.total ? sp.answered + '/' + sp.total + '問' : '問題は準備中' })),
        masteryChip(sp.level),
        sp.total ? h('button', { class: 'btn small-btn', type: 'button', 'aria-label': sm.name + ' だけ出題', onClick: () => startSession(app, stageSpec(app, st, sm)) }, 'この項目だけ') : null));
    }
    root.appendChild(box);
  }
  if (st.concepts.length) {
    const box = h('div', { class: 'card' }, h('h2', { text: '用語カード' }));
    const row = h('div', { class: 'chips' });
    st.concepts.forEach((c) => row.appendChild(h('button', { class: 'chip link', type: 'button', onClick: () => app.go('#/card/' + encodeURIComponent(c.id)) }, c.title)));
    box.appendChild(row);
    root.appendChild(box);
  }
  return root;
}

// ---- 復習 ----
export function renderReview(app) {
  const root = h('section', { class: 'view review' }, h('h1', { text: '復習' }));
  const today = dayNumber(new Date());
  const plan = todayReviewPlan(app.state, app.data.questionById, new Date());
  const up = upcoming(app.state.qstats, today, app.data.questionById);
  // 苦手の分析への入口（要件定義書 §6-4。下のメニューは増やさない）
  root.appendChild(h('button', { class: 'basics-entry weak-entry', type: 'button', 'data-review-weak-entry': '1', onClick: () => app.go('#/weak') },
    h('span', { class: 'row-main' }, h('strong', { text: '苦手の分析' }), h('span', { class: 'small', text: '分野ごとの正答率を見て、苦手な分野を解き直す' })),
    h('span', { class: 'basics-entry-arrow', 'aria-hidden': 'true', text: '›' })));
  root.appendChild(h('p', { class: 'small muted', text: 'まちがえた問題は、翌日・3日後・7日後に出ます。3回続けて正解すると卒業、まちがえると最初に戻ります。受験日を決めていると、受験日より後になる復習は入れません。1日に出すのは最大' + REVIEW_DAILY_LIMIT + '問で、苦手な問題から' + REVIEW_SESSION_SIZE + '問ずつ出します。' }));
  if (plan.ids.length) {
    root.appendChild(h('div', { class: 'card' },
      h('p', {}, h('strong', { class: 'big-num', text: plan.ids.length + '問' }), ' が今日の復習です'),
      plan.over > 0 ? reviewOverNote(plan.over) : null,
      h('button', { class: 'btn primary big', type: 'button', onClick: () => startSession(app, reviewSpec(app)) }, '復習を始める' + (plan.ids.length > REVIEW_SESSION_SIZE ? '（まず' + REVIEW_SESSION_SIZE + '問）' : ''))));
  } else if (plan.finished) {
    root.appendChild(h('div', { class: 'card done-today', 'data-review-finished': '1' },
      h('p', {}, '今日の復習の ', h('strong', { text: REVIEW_DAILY_LIMIT + '問' }), ' を終えました。'),
      reviewOverNote(plan.over),
      h('button', { class: 'btn', type: 'button', 'data-review-more': '1', onClick: () => startSession(app, reviewSpec(app, true)) }, 'もっと復習する' + (plan.rest.length > REVIEW_SESSION_SIZE ? '（まず' + REVIEW_SESSION_SIZE + '問）' : ''))));
  } else {
    root.appendChild(h('div', { class: 'card empty' }, h('p', { text: '今日の復習はありません。' }), h('p', { class: 'small muted', text: up.tomorrow || up.later ? 'つぎの復習が来たら、ここに出ます。' : 'ステージで問題を解くと、まちがえた問題がここに入ります。' })));
  }
  root.appendChild(h('div', { class: 'card' }, h('h2', { text: '復習の予定' }),
    h('p', { class: 'row-line' }, '今日以前: ', h('strong', { text: up.now + '問' })),
    h('p', { class: 'row-line' }, '明日: ', h('strong', { text: up.tomorrow + '問' })),
    h('p', { class: 'row-line' }, 'あさって以降: ', h('strong', { text: up.later + '問' }))));
  // 章のボス。最後に間違えた問題が3〜5問たまった章に現れる（要件定義書 §3-7）
  const bosses = availableBosses(app);
  const bbox = h('div', { class: 'card boss-list', 'data-review-boss': '1' }, h('h2', { text: '章のボス' }));
  if (bosses.length) {
    bbox.appendChild(h('p', { class: 'small muted', text: 'ボスをたおすと、間違えた問題の復習になります。' }));
    bosses.forEach((b) => bbox.appendChild(h('button', { class: 'boss-row', type: 'button', 'data-boss-go': b.stage.key, onClick: () => openBoss(app, b.stage, '#/review') },
      bossArt(app, b.stage, 'on'),
      h('span', { class: 'boss-row-text' }, h('strong', { text: bossName(app, b.stage) }), b.wins ? h('span', { class: 'small muted', text: 'たおした回数 ' + b.wins + ' 回' }) : null)
      , h('span', { class: 'boss-row-go', 'aria-hidden': 'true', text: '挑む ›' }))));
  } else {
    bbox.appendChild(h('p', { class: 'small muted', text: BOSS_TEXT.quiet }));
  }
  root.appendChild(bbox);
  const tbPlace = trueBossPlace(app, '#/review'); // 真ボス（全章のボスを倒すと現れる）
  if (tbPlace) root.appendChild(tbPlace);
  // 「あとで見る」へ入る（ゆっくり理解したい問題に自分で付けた印。復習の予定とは別）
  root.appendChild(h('div', { class: 'card' }, h('h2', { text: 'あとで見る' }),
    h('p', { class: 'small muted', text: '自分で印を付けた問題を、まとめて読み返せます。' }),
    h('button', { class: 'btn', type: 'button', 'data-review-later': '1', onClick: () => app.go('#/later') }, 'あとで見る（' + laterCount(app.state, app.data.questions) + '問）')));
  return root;
}
