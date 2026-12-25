import { describe, expect, it } from 'vitest'
import { html } from './html'

describe('html', () => {
  it('escapa valores interpolados', () => {
    const value = `<script>alert("x")</script> & 'y'`

    expect(html`<p title="${value}">${value}</p>`.value).not.toContain('<script>')
    expect(html`${value}`.value).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;')
  })

  it('compõe trechos sem escapar de novo e ignora vazios', () => {
    const items = ['a', 'b'].map((item) => html`<li>${item}</li>`)

    expect(html`<ul>${items}</ul>${false}${null}${undefined}${0}`.value).toBe('<ul><li>a</li><li>b</li></ul>0')
  })
})
