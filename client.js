/**
 * Browser half of the systemd integration: one Settings page that reports
 * whether this Harness runs as the service, whether the socket is enabled, and
 * offers install / uninstall / unit control.
 *
 * Document-relative bundle (the deployment's Client module format): plain React
 * from the shared module table, no Harness Client package imported as a value.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-systemd-service',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const CHANNEL = '/dsh-systemd'
    const NS = 'settings.systemd'

    const en = {
      nav: 'Systemd service',
      title: 'Systemd service',
      intro: 'Runs this dsh web as a socket-activated systemd service. Readiness, status and the idle stop all travel through systemd-notify; no libsystemd binding is loaded.',
      refresh: 'Refresh',
      statusTitle: 'Current state',
      modeLabel: 'Running as',
      modeService: 'systemd service',
      modeNotService: 'not the service',
      modeServiceHint: 'This process was started by systemd',
      modeNotServiceHint: 'The install and control actions below still work; this session only reports that it is not the unit itself.',
      modeProcess: 'Process',
      modeProcessNone: 'not under systemd',
      socketLabel: 'Socket unit',
      socketHint: 'Socket activation: the socket owns the TCP port and starts the service on the first connection.',
      serviceLabel: 'Service unit',
      installedLabel: 'Installed files',
      installedYes: 'installed',
      installedNo: 'not installed',
      installedPartial: 'incomplete',
      idleLabel: 'Idle exit',
      idleEnabled: 'enabled',
      idleDisabled: 'disabled',
      idleSummary: 'no client and no running work for {idle}s of {timeout}s',
      idleNotService: 'inactive outside the service',
      clientsLabel: 'Browser clients',
      clientsYes: 'connected',
      clientsNo: 'none',
      workLabel: 'Agent work',
      workBusy: 'running',
      workIdle: 'idle',
      relayLabel: 'Socket relay',
      relayActive: 'relaying {public} to {target}',
      relayDirect: 'serving the public port directly',
      listenPort: 'TCP port',
      settingsTitle: 'Install settings',
      scopeLabel: 'Scope',
      scopeSystem: 'System (/usr/local/lib/systemd/system)',
      scopeUser: 'User (/usr/local/lib/systemd/user)',
      scopeSystemHint: 'System units need root and start for the whole machine.',
      hostLabel: 'Bind address',
      hostHint: 'One concrete local address; wildcard binds are rejected by dsh web.',
      portLabel: 'Port',
      trustedLabel: 'Trusted hosts',
      trustedHint: 'One authority per line, for example app.example or app.example:8443. Needed when a proxy fronts the UI under another host name.',
      autoExitLabel: 'Stop when idle',
      autoExitHint: 'Leave the service once no browser client and no Agent work remain. The socket stays enabled, so the next request starts it again.',
      idleTimeoutLabel: 'Idle timeout (seconds)',
      workdirLabel: 'Working directory',
      save: 'Save settings',
      installing: 'Installing…',
      install: 'Install service',
      uninstalling: 'Removing…',
      uninstall: 'Uninstall',
      uninstallConfirm: 'Click again to remove every generated file',
      controlTitle: 'Controls',
      socketGroup: 'Socket',
      serviceGroup: 'Service',
      start: 'Start',
      stop: 'Stop',
      restart: 'Restart',
      enable: 'Enable',
      disable: 'Disable',
      busy: 'Working…',
      restartWarning: 'This dsh is the running service: restarting or removing it ends this connection. The page reconnects after the unit comes back.',
      noUnits: 'Install the service first; the unit controls appear once systemd knows the units.',
      logTitle: 'Last actions',
      saved: 'Settings saved.',
      installed: 'Service installed.',
      uninstalled: 'Service removed.',
      loadFailed: 'Could not read the service state.',
      actionFailed: 'The action failed.',
      filesLabel: 'Files',
      updateHint: 'Reinstall after changing these values so the units and the environment file pick them up.',
      envTitle: 'Environment file',
      envHint: 'These settings reach the service through EnvironmentFile=, not command-line flags.',
      empty: 'Nothing to show yet.',
      stateActive: 'active',
      stateInactive: 'inactive',
      stateFailed: 'failed',
      stateUnknown: 'unknown',
      stateEnabled: 'enabled',
      stateDisabled: 'disabled',
      stateStatic: 'static',
      stateNotInstalled: 'not installed',
    }

    const zh = {
      nav: 'Systemd 服务',
      title: 'Systemd 服务',
      intro: '把当前 dsh web 安装为 socket 激活的 systemd 服务。就绪通知、状态与空闲退出都通过 systemd-notify 命令完成，不在 JS 中链接 libsystemd。',
      refresh: '刷新',
      statusTitle: '当前状态',
      modeLabel: '运行方式',
      modeService: 'systemd 服务',
      modeNotService: '非服务模式',
      modeServiceHint: '本进程由 systemd 启动',
      modeNotServiceHint: '下方的安装与控制操作依然可用；这只说明当前会话本身不是该 unit。',
      modeProcess: '进程',
      modeProcessNone: '不在 systemd 下',
      socketLabel: 'Socket unit',
      socketHint: 'Socket 激活：由 socket 占用 TCP 端口，首个连接到达时启动服务。',
      serviceLabel: 'Service unit',
      installedLabel: '已安装文件',
      installedYes: '已安装',
      installedNo: '未安装',
      installedPartial: '不完整',
      idleLabel: '空闲退出',
      idleEnabled: '已启用',
      idleDisabled: '已禁用',
      idleSummary: '无客户端且无运行中工作，已空闲 {idle}s / {timeout}s',
      idleNotService: '非服务模式时不生效',
      clientsLabel: '浏览器客户端',
      clientsYes: '已连接',
      clientsNo: '无',
      workLabel: 'Agent 工作',
      workBusy: '运行中',
      workIdle: '空闲',
      relayLabel: 'Socket 转发',
      relayActive: '正在转发 {public} → {target}',
      relayDirect: '直接监听公网端口',
      listenPort: 'TCP 端口',
      settingsTitle: '安装设置',
      scopeLabel: '作用域',
      scopeSystem: '系统（/usr/local/lib/systemd/system）',
      scopeUser: '用户（/usr/local/lib/systemd/user）',
      scopeSystemHint: '系统级 unit 需要 root，并对整机生效。',
      hostLabel: '监听地址',
      hostHint: '必须是本机某个具体地址；dsh web 拒绝通配地址。',
      portLabel: '端口',
      trustedLabel: '受信任主机',
      trustedHint: '每行一个 authority，例如 app.example 或 app.example:8443。经由代理以其他域名访问时需要。',
      autoExitLabel: '空闲时退出',
      autoExitHint: '当既没有浏览器客户端、也没有 Agent 工作时退出服务。socket 保持启用，下一次请求会重新启动它。',
      idleTimeoutLabel: '空闲超时（秒）',
      workdirLabel: '工作目录',
      save: '保存设置',
      installing: '安装中…',
      install: '安装服务',
      uninstalling: '卸载中…',
      uninstall: '卸载',
      uninstallConfirm: '再次点击以删除全部生成的文件',
      controlTitle: '控制',
      socketGroup: 'Socket',
      serviceGroup: '服务',
      start: '启动',
      stop: '停止',
      restart: '重启',
      enable: '启用',
      disable: '禁用',
      busy: '处理中…',
      restartWarning: '当前 dsh 正是运行中的服务：重启或卸载会中断本连接，unit 恢复后页面会重新连上。',
      noUnits: '请先安装服务；systemd 认识这些 unit 后控制按钮才可用。',
      logTitle: '最近操作',
      saved: '设置已保存。',
      installed: '服务已安装。',
      uninstalled: '服务已移除。',
      loadFailed: '无法读取服务状态。',
      actionFailed: '操作失败。',
      filesLabel: '文件',
      updateHint: '修改这些值后需要重新安装，unit 与环境文件才会更新。',
      envTitle: '环境文件',
      envHint: '这些设置通过 EnvironmentFile= 传给服务，而不是命令行参数。',
      empty: '暂无内容。',
      stateActive: '运行中',
      stateInactive: '未运行',
      stateFailed: '失败',
      stateUnknown: '未知',
      stateEnabled: '已启用',
      stateDisabled: '已禁用',
      stateStatic: '静态',
      stateNotInstalled: '未安装',
    }

    const CSS = `
.dsd-page { display: flex; flex-direction: column; gap: 20px; width: 100%; min-width: 0; padding: 8px 0; color: var(--dsw-alias-label-primary); }
.dsd-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.dsd-title { margin: 0 0 4px; font-size: 18px; line-height: 28px; font-weight: 500; }
.dsd-intro { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsd-card { min-width: 0; padding: 14px 16px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.dsd-cardHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
.dsd-cardTitle { margin: 0; font-size: 13px; line-height: 22px; font-weight: 600; }
.dsd-row { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 7px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l1); font-size: 13px; line-height: 20px; }
.dsd-row:last-child { border-bottom: none; }
.dsd-name { color: var(--dsw-alias-label-secondary); flex: none; }
.dsd-value { min-width: 0; text-align: right; overflow-wrap: anywhere; }
.dsd-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.dsd-chip { display: inline-flex; align-items: center; gap: 5px; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dsd-chip[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); border-color: currentColor; }
.dsd-chip[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); border-color: currentColor; }
.dsd-chip[data-tone="bad"] { color: var(--dsw-alias-state-error-primary); border-color: currentColor; }
.dsd-chip[data-tone="idle"] { color: var(--dsw-alias-state-idle-primary); border-color: currentColor; }
.dsd-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 16px; margin-top: 10px; }
.dsd-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dsd-fieldFull { grid-column: 1 / -1; }
.dsd-fieldLabel { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-hint { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-input, .dsd-textarea { box-sizing: border-box; width: 100%; font: inherit; font-size: 13px; line-height: 20px; padding: 5px 8px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; }
.dsd-textarea { min-height: 62px; resize: vertical; }
.dsd-input:focus-visible, .dsd-textarea:focus-visible, .dsd-btn:focus-visible, .dsd-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsd-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
.dsd-btn { font: inherit; font-size: 13px; line-height: 20px; padding: 4px 12px; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; cursor: pointer; }
.dsd-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dsd-btn:disabled { opacity: 0.55; cursor: default; }
.dsd-btn[data-tone="primary"] { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsd-btn[data-tone="danger"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dsd-switchRow { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 8px 0; }
.dsd-switch { flex: none; position: relative; width: 36px; height: 20px; padding: 0; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); cursor: pointer; }
.dsd-switch[data-on="true"] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsd-knob { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-bg-base); transition: transform 120ms ease; }
.dsd-switch[data-on="true"] .dsd-knob { transform: translateX(16px); }
.dsd-banner { padding: 8px 12px; border-radius: 8px; font-size: 13px; line-height: 20px; border: 0.5px solid var(--dsw-alias-border-l2); }
.dsd-banner[data-tone="bad"] { color: var(--dsw-alias-state-error-primary); border-color: currentColor; }
.dsd-banner[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); border-color: currentColor; }
.dsd-banner[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); border-color: currentColor; }
.dsd-log { margin: 8px 0 0; padding: 8px 10px; max-height: 180px; overflow: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dsd-files { margin: 6px 0 0; padding: 0; list-style: none; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-groupLabel { margin: 10px 0 2px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
@media (max-width: 560px) {
  .dsd-grid { grid-template-columns: minmax(0, 1fr); }
  .dsd-row { flex-direction: column; align-items: flex-start; gap: 2px; }
  .dsd-value { text-align: left; }
}
`

    /** Build one styled chip. */
    function Chip(text, tone) {
      return h('span', { className: 'dsd-chip', 'data-tone': tone ?? 'none' }, text)
    }

    /** One label/value row. */
    function Row(name, value) {
      return h('div', { className: 'dsd-row', key: name }, h('span', { className: 'dsd-name' }, name), h('span', { className: 'dsd-value' }, value))
    }

    function stateLabel(t, state) {
      switch (state) {
        case 'active': return t('stateActive')
        case 'inactive': return t('stateInactive')
        case 'failed': return t('stateFailed')
        case 'enabled': return t('stateEnabled')
        case 'disabled': return t('stateDisabled')
        case 'static': return t('stateStatic')
        case 'not-found':
        case 'unknown':
          return t('stateUnknown')
        default: return state ?? t('stateUnknown')
      }
    }

    function unitTone(state) {
      if (state === 'active' || state === 'enabled') return 'ok'
      if (state === 'failed') return 'bad'
      if (state === 'inactive' || state === 'disabled') return 'idle'
      return 'none'
    }

    function format(value) {
      return value === null || value === undefined || value === '' ? '—' : String(value)
    }

    /** The Settings page. */
    function SystemdSection(props) {
      const t = props.t
      const call = props.call
      const [state, setState] = React.useState({
        phase: 'loading', status: null, error: null, notice: null, busy: '', log: [], warnings: [],
      })
      const [draftState, setDraft] = React.useState(null)
      const [dirty, setDirty] = React.useState(false)
      const [confirming, setConfirming] = React.useState('')
      const dirtyRef = React.useRef(false)

      // A user's unsaved edits win over a refreshed snapshot.
      const applyStatus = React.useCallback((status) => {
        if (dirtyRef.current) return
        setDraft({
          scope: status.options.scope,
          host: status.options.host,
          port: String(status.options.port),
          trustedHosts: status.options.trustedHosts.join('\n'),
          autoExit: status.options.autoExit,
          idleTimeoutSeconds: String(status.options.idleTimeoutSeconds),
          workdir: status.options.workdir,
        })
      }, [])

      const refresh = React.useCallback(async () => {
        try {
          const value = await call('status', null)
          setState(current => ({ ...current, phase: 'ready', status: value, error: null }))
          applyStatus(value)
        } catch (error) {
          setState(current => ({ ...current, phase: 'error', error: error instanceof Error ? error.message : String(error) }))
        }
      }, [call, applyStatus])

      React.useEffect(() => {
        void refresh()
      }, [refresh])

      React.useEffect(() => {
        if (confirming === '') return undefined
        const timer = setTimeout(() => setConfirming(''), 5000)
        return () => clearTimeout(timer)
      }, [confirming])

      const payload = () => ({
        scope: draft.scope,
        host: draft.host,
        port: Number(draft.port),
        trustedHosts: draft.trustedHosts.split('\n').map(line => line.trim()).filter(Boolean),
        autoExit: draft.autoExit,
        idleTimeoutSeconds: Number(draft.idleTimeoutSeconds),
        workdir: draft.workdir,
      })

      const perform = React.useCallback(async (endpoint, body, busyKey, notice) => {
        setState(current => ({ ...current, busy: busyKey, error: null, notice: null }))
        try {
          const value = await call(endpoint, body)
          dirtyRef.current = false
          setDirty(false)
          setState(current => ({
            ...current,
            busy: '',
            status: value?.status ?? current.status,
            log: value?.log ?? [],
            warnings: value?.warnings ?? [],
            notice: notice ?? null,
          }))
          if (value?.status) applyStatus(value.status)
        } catch (error) {
          setState(current => ({
            ...current,
            busy: '',
            error: `${t('actionFailed')} ${error instanceof Error ? error.message : String(error)}`,
          }))
        }
      }, [call, applyStatus, t])

      const status = state.status
      const busy = state.busy !== ''

      if (state.phase === 'loading') {
        return h('div', { className: 'dsd-page' }, h('style', null, CSS), h('h2', { className: 'dsd-title' }, t('title')), h('p', { className: 'dsd-intro' }, t('empty')))
      }
      if (state.phase === 'error' || status === null) {
        return h('div', { className: 'dsd-page' },
          h('style', null, CSS),
          h('h2', { className: 'dsd-title' }, t('title')),
          h('div', { className: 'dsd-banner', 'data-tone': 'bad' }, `${t('loadFailed')} ${state.error ?? ''}`),
          h('div', { className: 'dsd-actions' }, h('button', { className: 'dsd-btn', type: 'button', onClick: () => { void refresh() } }, t('refresh'))),
        )
      }

      const process = status.process
      const socket = status.socket ?? {}
      const service = status.service ?? {}
      const install = status.install ?? {}
      const idle = status.idle ?? {}
      const isService = process.isService === true
      const installed = install.installed === true
      const partial = install.partial === true
      const draft = draftState ?? {
        scope: status.options.scope,
        host: status.options.host,
        port: String(status.options.port),
        trustedHosts: status.options.trustedHosts.join('\n'),
        autoExit: status.options.autoExit,
        idleTimeoutSeconds: String(status.options.idleTimeoutSeconds),
        workdir: status.options.workdir,
      }

      const cards = []

      // ---- status -------------------------------------------------------
      cards.push(h('section', { className: 'dsd-card', key: 'status' },
        h('div', { className: 'dsd-cardHead' },
          h('h3', { className: 'dsd-cardTitle' }, t('statusTitle')),
          h('button', { className: 'dsd-btn', type: 'button', disabled: busy, onClick: () => { void refresh() } }, t('refresh'))),
        Row(t('modeLabel'), h('span', null,
          Chip(isService ? t('modeService') : t('modeNotService'), isService ? 'ok' : 'idle'),
          ' ',
          h('span', { className: 'dsd-hint' }, isService ? t('modeServiceHint') : t('modeNotServiceHint')))),
        Row(t('modeProcess'), h('span', { className: 'dsd-mono' }, [
          `pid ${format(process.pid)}`,
          process.cgroupUnit === null ? null : ` · ${process.cgroupUnit}`,
          process.invocationId === null ? null : ` · invocation ${String(process.invocationId).slice(0, 8)}`,
        ].filter(Boolean).join(''))),
        Row(t('socketLabel'), h('span', null,
          Chip(stateLabel(t, socket.activeState), unitTone(socket.activeState)),
          ' ',
          Chip(stateLabel(t, socket.unitFileState), unitTone(socket.unitFileState)),
          ' ',
          h('span', { className: 'dsd-mono' }, `${t('listenPort')} ${format(status.options.port)}`))),
        Row(t('serviceLabel'), h('span', null,
          Chip(stateLabel(t, service.activeState), unitTone(service.activeState)),
          ' ',
          Chip(stateLabel(t, service.unitFileState), unitTone(service.unitFileState)),
          service.mainPid ? ' ' : null,
          service.mainPid ? h('span', { className: 'dsd-mono' }, `pid ${service.mainPid}`) : null)),
        Row(t('installedLabel'), h('span', null,
          Chip(installed ? t('installedYes') : partial ? t('installedPartial') : t('installedNo'), installed ? 'ok' : partial ? 'warn' : 'idle'),
          ' ',
          h('span', { className: 'dsd-mono' }, format(install.dir)))),
        Row(t('relayLabel'), process.relay
          ? t('relayActive').replace('{public}', String(process.relay.publicPort)).replace('{target}', String(process.relay.targetPort))
          : t('relayDirect')),
        Row(t('idleLabel'), isService
          ? h('span', null,
              Chip(idle.autoExit ? t('idleEnabled') : t('idleDisabled'), idle.autoExit ? 'ok' : 'idle'),
              ' ',
              h('span', { className: 'dsd-hint' }, t('idleSummary').replace('{idle}', String(idle.idleSeconds)).replace('{timeout}', String(idle.timeoutSeconds))))
          : h('span', { className: 'dsd-hint' }, t('idleNotService'))),
        Row(t('clientsLabel'), Chip(idle.hasClient ? t('clientsYes') : t('clientsNo'), idle.hasClient ? 'ok' : 'idle')),
        Row(t('workLabel'), Chip(idle.busy ? t('workBusy') : t('workIdle'), idle.busy ? 'warn' : 'idle')),
      ))

      if (state.error !== null) {
        cards.push(h('div', { className: 'dsd-banner', key: 'error', 'data-tone': 'bad' }, state.error))
      }
      if (state.notice !== null) {
        cards.push(Array.isArray(state.notice)
          ? h('div', { className: 'dsd-banner', key: 'notice', 'data-tone': 'ok' }, state.notice.map((line, index) => h('div', { key: `n${index}` }, line)))
          : h('div', { className: 'dsd-banner', key: 'notice', 'data-tone': 'ok' }, state.notice))
      }
      for (const [index, warning] of (state.warnings ?? []).entries()) {
        cards.push(h('div', { className: 'dsd-banner', key: `warn${index}`, 'data-tone': 'warn' }, warning))
      }

      // ---- install settings --------------------------------------------
      const field = (label, control, hint, full) => h('label', { className: `dsd-field${full ? ' dsd-fieldFull' : ''}`, key: label },
        h('span', { className: 'dsd-fieldLabel' }, label),
        control,
        hint === null ? null : h('span', { className: 'dsd-hint' }, hint))

      const edit = (patch) => {
        dirtyRef.current = true
        setDirty(true)
        setDraft(current => ({ ...(current ?? draft), ...patch }))
      }

      cards.push(h('section', { className: 'dsd-card', key: 'settings' },
        h('h3', { className: 'dsd-cardTitle' }, t('settingsTitle')),
        h('div', { className: 'dsd-grid' },
          field(t('scopeLabel'),
            h('select', {
              className: 'dsd-input',
              value: draft.scope,
              onChange: event => edit({ scope: event.target.value }),
            },
              h('option', { value: 'system' }, t('scopeSystem')),
              h('option', { value: 'user' }, t('scopeUser'))),
            t('scopeSystemHint'), true),
          field(t('hostLabel'),
            h('input', {
              className: 'dsd-input', type: 'text', value: draft.host, spellCheck: false,
              onChange: event => edit({ host: event.target.value }),
            }),
            t('hostHint')),
          field(t('portLabel'),
            h('input', {
              className: 'dsd-input', type: 'number', min: 1, max: 65535, value: draft.port,
              onChange: event => edit({ port: event.target.value }),
            }),
            null),
          field(t('trustedLabel'),
            h('textarea', {
              className: 'dsd-textarea', value: draft.trustedHosts, spellCheck: false, rows: 3,
              onChange: event => edit({ trustedHosts: event.target.value }),
            }),
            t('trustedHint'), true),
          field(t('idleTimeoutLabel'),
            h('input', {
              className: 'dsd-input', type: 'number', min: 30, max: 86400, value: draft.idleTimeoutSeconds,
              disabled: !draft.autoExit,
              onChange: event => edit({ idleTimeoutSeconds: event.target.value }),
            }),
            null),
          field(t('workdirLabel'),
            h('input', {
              className: 'dsd-input', type: 'text', value: draft.workdir, spellCheck: false,
              onChange: event => edit({ workdir: event.target.value }),
            }),
            null),
        ),
        h('div', { className: 'dsd-switchRow' },
          h('span', { className: 'dsd-field' },
            h('span', { className: 'dsd-fieldLabel' }, t('autoExitLabel')),
            h('span', { className: 'dsd-hint' }, t('autoExitHint'))),
          h('button', {
            type: 'button', role: 'switch', className: 'dsd-switch',
            'aria-checked': draft.autoExit ? 'true' : 'false',
            'aria-label': t('autoExitLabel'),
            'data-on': draft.autoExit ? 'true' : 'false',
            onClick: () => edit({ autoExit: !draft.autoExit }),
          }, h('span', { className: 'dsd-knob' }))),
        h('div', { className: 'dsd-actions' },
          h('button', {
            className: 'dsd-btn', type: 'button', disabled: busy || !dirty,
            onClick: () => { void perform('save-options', payload(), 'save', t('saved')) },
          }, t('save')),
          h('button', {
            className: 'dsd-btn', type: 'button', 'data-tone': 'primary', disabled: busy,
            onClick: () => { void perform('install', payload(), 'install', t('installed')) },
          }, busy === 'install' ? t('installing') : t('install')),
          h('button', {
            className: 'dsd-btn', type: 'button', 'data-tone': 'danger', disabled: busy,
            onClick: () => {
              if (confirming !== 'uninstall') {
                setConfirming('uninstall')
                return
              }
              setConfirming('')
              void perform('uninstall', { scope: draft.scope }, 'uninstall', t('uninstalled'))
            },
          }, busy === 'uninstall' ? t('uninstalling') : confirming === 'uninstall' ? t('uninstallConfirm') : t('uninstall'))),
        h('p', { className: 'dsd-hint' }, t('updateHint')),
      ))

      // ---- controls ----------------------------------------------------
      const controlButton = (group, action, label, tone) => h('button', {
        className: 'dsd-btn',
        type: 'button',
        key: `${group}-${action}`,
        ...(tone === undefined ? {} : { 'data-tone': tone }),
        disabled: busy || !installed,
        onClick: () => { void perform('control', { target: group, action }, `${group}:${action}`, null) },
      }, busy === `${group}:${action}` ? t('busy') : label)

      cards.push(h('section', { className: 'dsd-card', key: 'controls' },
        h('h3', { className: 'dsd-cardTitle' }, t('controlTitle')),
        isService ? h('p', { className: 'dsd-banner', 'data-tone': 'warn' }, t('restartWarning')) : null,
        h('div', { className: 'dsd-groupLabel' }, t('socketGroup')),
        h('div', { className: 'dsd-actions' },
          controlButton('socket', 'start', t('start')),
          controlButton('socket', 'stop', t('stop')),
          controlButton('socket', 'restart', t('restart'), 'primary'),
          controlButton('socket', 'enable', t('enable')),
          controlButton('socket', 'disable', t('disable'))),
        h('div', { className: 'dsd-groupLabel' }, t('serviceGroup')),
        h('div', { className: 'dsd-actions' },
          controlButton('service', 'start', t('start')),
          controlButton('service', 'stop', t('stop')),
          controlButton('service', 'restart', t('restart'), 'primary'),
          controlButton('service', 'enable', t('enable')),
          controlButton('service', 'disable', t('disable'))),
        installed ? null : h('p', { className: 'dsd-hint' }, t('noUnits')),
      ))

      // ---- files and environment ---------------------------------------
      if (installed && Array.isArray(install.files) && install.files.length > 0) {
        cards.push(h('section', { className: 'dsd-card', key: 'files' },
          h('h3', { className: 'dsd-cardTitle' }, t('envTitle')),
          h('p', { className: 'dsd-hint' }, t('envHint')),
          h('ul', { className: 'dsd-files' }, install.files.map(file =>
            h('li', { key: file.path, className: 'dsd-mono' }, `${file.exists ? '✓' : '✗'} ${file.path}`)))))
      }

      // ---- log ---------------------------------------------------------
      if ((state.log ?? []).length > 0) {
        cards.push(h('section', { className: 'dsd-card', key: 'log' },
          h('h3', { className: 'dsd-cardTitle' }, t('logTitle')),
          h('pre', { className: 'dsd-log' }, state.log.join('\n'))))
      }

      return h('div', { className: 'dsd-page' },
        h('style', null, CSS),
        h('div', { className: 'dsd-head' },
          h('div', null,
            h('h2', { className: 'dsd-title' }, t('title')),
            h('p', { className: 'dsd-intro' }, t('intro')))),
        ...cards,
      )
    }

    return {
      inject: ['slots', 'locale', 'connection'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, 'en', en), 'systemd-service: english copy')
        ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'systemd-service: chinese copy')

        /** Call one Host endpoint over the package-private connection channel. */
        const call = async (endpoint, body) => {
          const result = await ctx.connection.rpc.call(CHANNEL, endpoint, body ?? null)
          if (result === undefined || result === null) throw new Error(`no answer from ${endpoint}`)
          if (result.ok !== true) {
            const failure = result.error ?? {}
            throw new Error(failure.message ?? failure.code ?? `request ${endpoint} failed`)
          }
          return result.value
        }

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'systemd-service',
          order: 40,
          label: () => t('nav'),
          locale: NS,
          inject: () => ({ call }),
        }, SystemdSection))
      },
    }
  },
})
