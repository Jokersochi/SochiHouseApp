import React from 'react'
import { Link } from 'react-router-dom'

const principles = [
  {
    number: '01',
    title: 'Начать с участка, а не с картинки',
    description: 'Соберите пятно дома, бассейн и парковку без пересечений, а затем зафиксируйте, каких исходных данных ещё не хватает.',
  },
  {
    number: '02',
    title: 'Сделать неизвестное видимым',
    description: 'Границы, ГПЗУ, топосъёмка, геология и сети показываются отдельно от красивого эскиза — без обещаний нормативного согласования.',
  },
  {
    number: '03',
    title: 'Довести до решения с клиентом',
    description: 'Отправьте защищённую ссылку, получите вопросы и передайте один ясный пакет профильному специалисту.',
  },
]

export function Landing() {
  return (
    <main style={{ maxWidth: 1180, margin: '0 auto', padding: 'clamp(32px, 7vw, 84px) 24px 72px' }}>
      <section style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(280px, .8fr)', alignItems: 'center', gap: 'clamp(32px, 7vw, 84px)' }}>
        <div>
          <div style={{ display: 'inline-flex', padding: '7px 11px', borderRadius: 999, background: 'rgba(13,148,136,.1)', color: '#0f766e', fontSize: 13, fontWeight: 700, letterSpacing: '.02em' }}>ДЛЯ ЧАСТНЫХ ДОМОВ В СОЧИ</div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(2.3rem, 6vw, 4.5rem)', lineHeight: 1.04, letterSpacing: '-.045em', margin: '18px 0 20px', color: 'var(--text-primary)' }}>От участка к честному решению — за один рабочий сеанс.</h1>
          <p style={{ fontSize: 'clamp(1.05rem, 2vw, 1.25rem)', lineHeight: 1.6, color: 'var(--text-secondary)', maxWidth: 700, margin: 0 }}>Sochi House собирает параметрический эскиз, показывает, что действительно помещается на участке, и превращает недостающие исходные данные в конкретный список следующих действий.</p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 30 }}>
            <Link to="/studio" className="ds-btn ds-btn-teal" style={{ padding: '14px 20px', fontSize: 16, textDecoration: 'none', display: 'inline-block' }}>Собрать эскиз участка</Link>
            <a href="#how-it-works" className="ds-btn ds-btn-secondary" style={{ padding: '14px 20px', fontSize: 16, textDecoration: 'none', display: 'inline-block' }}>Как это работает</a>
          </div>
          <p style={{ margin: '16px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>Эскиз не заменяет ГПЗУ, изыскания, расчёты и проверку специалистом.</p>
        </div>
        <aside style={{ padding: 'clamp(22px, 4vw, 36px)', borderRadius: 24, background: 'linear-gradient(150deg, #0f766e, #164e63)', color: '#fff', boxShadow: '0 24px 60px rgba(15,118,110,.22)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.1em', opacity: .75 }}>ПАСПОРТ ЭСКИЗА</div>
          <div style={{ marginTop: 24, fontSize: 20, lineHeight: 1.3, fontWeight: 600 }}>Не «всё согласовано», а ясная картина того, что уже проверено и что нужно получить дальше.</div>
          <div style={{ display: 'grid', gap: 10, marginTop: 30 }}>
            {['Геометрия дома и участка', 'Исходные данные участка', 'Клиентская ссылка и вопросы'].map((item) => <div key={item} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '11px 0', borderTop: '1px solid rgba(255,255,255,.18)', fontSize: 14 }}><span aria-hidden="true" style={{ color: '#99f6e4', fontWeight: 800 }}>✓</span>{item}</div>)}
          </div>
        </aside>
      </section>

      <section id="how-it-works" style={{ marginTop: 'clamp(56px, 9vw, 110px)' }}>
        <div style={{ maxWidth: 680 }}>
          <div style={{ color: 'var(--accent-teal)', fontWeight: 700, fontSize: 13, letterSpacing: '.08em' }}>ПЕТЛЯ ЦЕННОСТИ</div>
          <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', letterSpacing: '-.03em', margin: '10px 0 0' }}>Не ещё один универсальный редактор дома.</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16, marginTop: 30 }}>
          {principles.map((item) => (
            <article key={item.number} style={{ padding: 24, minHeight: 190, background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)' }}>
              <div style={{ color: 'var(--accent-teal)', fontWeight: 800, fontSize: 13 }}>{item.number}</div>
              <h3 style={{ margin: '14px 0 8px', fontSize: 18 }}>{item.title}</h3>
              <p style={{ margin: 0, lineHeight: 1.55, color: 'var(--text-secondary)', fontSize: 14 }}>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 'clamp(56px, 9vw, 110px)', padding: 'clamp(24px, 5vw, 48px)', borderRadius: 24, background: '#fff', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24 }}>
        <div><h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.5rem, 3vw, 2.15rem)' }}>Сначала — один реальный участок.</h2><p style={{ margin: '8px 0 0', color: 'var(--text-secondary)' }}>Создайте концепт, сохраните проект и пригласите клиента к обсуждению по защищённой ссылке.</p></div>
        <Link to="/studio" className="ds-btn ds-btn-primary" style={{ padding: '14px 20px', textDecoration: 'none', display: 'inline-block', whiteSpace: 'nowrap' }}>Открыть студию</Link>
      </section>
    </main>
  )
}
