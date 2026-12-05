import { describe, expect, it } from 'vitest'
import { normalizeApps } from '../appNormalize'

describe('normalizeApps', () => {
  it('keeps real apps, filters installers/updates, and prefers start menu entries', () => {
    const apps = normalizeApps({
      shortcuts: [
        {
          name: 'Notepad',
          target: 'C:\\Windows\\System32\\notepad.exe',
          lnk: 'C:\\fake\\Notepad.lnk',
        },
        {
          name: 'Notepad',
          target: 'C:\\Windows\\System32\\notepad.exe',
          lnk: 'C:\\fake\\Notepad2.lnk',
        },
        {
          name: 'Uninstall Foo',
          target: 'C:\\Foo\\uninstall.exe',
          lnk: 'C:\\fake\\Uninstall Foo.lnk',
        },
        {
          name: 'Agent OS',
          target: 'C:\\AgentOS\\Agent OS.exe',
          lnk: 'C:\\fake\\Agent OS.lnk',
        },
      ],
      registry: [
        {
          name: 'FooApp',
          version: '1.2.3',
          publisher: 'Foo Inc',
          installLocation: 'C:\\Program Files\\Foo',
          displayIcon: '"C:\\Program Files\\Foo\\foo.exe",0',
        },
        {
          name: 'Update for Foo',
          displayIcon: 'C:\\Program Files\\Foo\\update.exe',
        },
      ],
    })

    const names = apps.map((app) => app.name)
    expect(names).toContain('Notepad')
    expect(names).toContain('FooApp')
    expect(names).not.toContain('Uninstall Foo')
    expect(names).not.toContain('Update for Foo')
    expect(names).not.toContain('Agent OS')
    expect(names.filter((name) => name === 'Notepad')).toHaveLength(1)

    const notepad = apps.find((app) => app.name === 'Notepad')
    expect(notepad?.source).toBe('start-menu')
    expect(notepad?.executable.toLowerCase()).toContain('notepad.exe')

    const foo = apps.find((app) => app.name === 'FooApp')
    expect(foo?.source).toBe('registry')
    expect(foo?.publisher).toBe('Foo Inc')
    expect(foo?.version).toBe('1.2.3')
    expect(foo?.executable).toBe('C:\\Program Files\\Foo\\foo.exe')
  })

  it('produces stable ids for the same app', () => {
    const first = normalizeApps({
      shortcuts: [{ name: 'Notepad', target: 'C:\\Windows\\notepad.exe', lnk: 'C:\\a.lnk' }],
    })
    const second = normalizeApps({
      shortcuts: [{ name: 'Notepad', target: 'C:\\Windows\\notepad.exe', lnk: 'C:\\a.lnk' }],
    })
    expect(first[0]?.id).toBe(second[0]?.id)
  })
})
