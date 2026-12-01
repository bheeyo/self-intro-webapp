// 응원 게이지: Lv. + EXP 바 + "+10 EXP" / "LEVEL UP!" 표시
export default function CheerGauge({ exp, effect }) {
  const level = Math.floor(exp / 100) + 1;
  const progress = exp % 100;

  return (
    <div className="cheer-gauge">
      <div className="cheer-gauge__top">
        <span className="cheer-gauge__level">Lv. {level}</span>
        <span className="cheer-gauge__exp">{progress} / 100 EXP</span>
        {effect && (
          <span key={effect.id} className="cheer-gauge__gain">
            +10 EXP
          </span>
        )}
        {effect && effect.levelUp && (
          <span key={`lv-${effect.id}`} className="cheer-gauge__levelup">
            LEVEL UP!
          </span>
        )}
      </div>
      <div
        className="cheer-gauge__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div className="cheer-gauge__fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="cheer-gauge__total">누적 응원 {exp} EXP</p>
    </div>
  );
}
