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
      intro: 'Runs this dsh web as a socket-activated systemd service. Readiness, status and the idle stop travel through systemd-notify; no libsystemd library is loaded.',
      loading: 'Reading the service state…',
      refresh: 'Refresh',
      statusTitle: 'Current state',
      modeLabel: 'Running as',
      modeService: 'systemd service',
      modeNotService: 'not the service',
      modeServiceHint: 'This process was started by systemd',
      modeNotServiceHint: 'Installing and controlling the units still works from here; only this session is not the unit itself.',
      modeProcess: 'Process',
      socketLabel: 'Socket unit',
      serviceLabel: 'Service unit',
      installedLabel: 'Installed files',
      installedYes: 'installed',
      installedNo: 'not installed',
      installedPartial: 'incomplete',
      idleLabel: 'Idle exit',
      idleEnabled: 'enabled',
      idleDisabled: 'disabled',
      idleQuiet: 'no client and no work for {idle}s of {timeout}s',
      idlePausedClient: 'paused: a browser client is connected',
      idlePausedWork: 'paused: Agent work is running',
      idleNotService: 'inactive outside the service',
      idleStopsIn: 'stops in {left}s',
      clientsLabel: 'Browser clients',
      clientsYes: 'connected',
      clientsNo: 'none',
      workLabel: 'Agent work',
      workBusy: 'running',
      workIdle: 'idle',
      relayLabel: 'Socket relay',
      relayActive: 'port {public} forwarded to {target}',
      relayDirect: 'serving the public port directly',
      urlLabel: 'URL',
      settingsTitle: 'Install settings',
      scopeLabel: 'Scope',
      scopeSystem: 'System',
      scopeUser: 'User',
      scopeSystemHint: 'System units need root and serve the whole machine: /usr/local/lib/systemd/system.',
      scopeUserHint: 'User units serve this account only: /usr/local/lib/systemd/user.',
      hostLabel: 'Bind address',
      hostHint: 'One concrete local address; dsh web rejects wildcard binds.',
      portLabel: 'Port',
      trustedLabel: 'Trusted hosts',
      trustedHint: 'One authority per line, for example app.example or app.example:8443. Needed when a proxy fronts the UI under another host name.',
      autoExitLabel: 'Stop when idle',
      autoExitHint: 'Leave the service once no browser client and no Agent work remain. The socket stays enabled, so the next request starts it again.',
      idleTimeoutLabel: 'Idle timeout (seconds)',
      workdirLabel: 'Working directory',
      workdirHint: 'Absolute path the service starts in.',
      save: 'Save settings',
      saving: 'Saving…',
      install: 'Install service',
      installing: 'Installing…',
      uninstall: 'Uninstall',
      uninstalling: 'Removing…',
      confirmUninstall: 'Click again to remove the units',
      controlTitle: 'Controls',
      socketGroup: 'Socket',
      serviceGroup: 'Service',
      start: 'Start',
      stop: 'Stop',
      restart: 'Restart',
      enable: 'Enable',
      disable: 'Disable',
      busy: 'Working…',
      waitingRestart: 'Waiting for the service to come back…',
      startHint: 'Starting the socket also opens one connection, so systemd activates the service right away instead of waiting for a browser request.',
      selfWarning: 'This dsh is the running service: stopping, restarting or removing it ends this connection.',
      armSelf: 'Click again to continue',
      noUnits: 'Install the service first. The controls stay disabled until the units exist.',
      logTitle: 'Last actions',
      saved: 'Settings saved. Reinstall to apply them to the units.',
      installed: 'Service installed.',
      uninstalled: 'Service removed.',
      nextStep: 'Next: start the socket, then open {url}.',
      loadFailed: 'Could not read the service state.',
      actionFailed: 'The action failed.',
      unsupported: 'systemd is not available on this host.',
      unsupportedHint: 'This page installs systemd units and needs Linux with a running systemd. Everything above still describes the last installation.',
      filesTitle: 'Installed files',
      roleService: 'service',
      roleSocket: 'socket',
      roleEnvironment: 'environment',
      roleLauncher: 'launcher',
      pendingHint: 'Saved settings differ from the installed units. Reinstall to apply them.',
      portError: 'Enter a whole number between 1 and 65535.',
      idleError: 'Enter at least 30 seconds.',
      hostError: 'Enter a bind address.',
      workdirError: 'Enter an absolute path.',
      reloadHint: 'Reinstall after changing these values so the units and the environment file pick them up.',
      envHint: 'Settings reach the service through EnvironmentFile=; the launcher turns them into dsh web flags.',
      stateActive: 'active',
      stateInactive: 'inactive',
      stateFailed: 'failed',
      stateUnknown: 'unknown',
      stateEnabled: 'enabled',
      stateDisabled: 'disabled',
      stateStatic: 'static',
      stateNotInstalled: 'not installed',
      failureNeedsRoot: 'Installing system units requires root. Choose the user scope or run dsh as root.',
      failureNoCommand: 'Could not locate the dsh executable to start. Put dsh on PATH and retry.',
      failureWrite: 'The unit files could not be written.',
      failureNotInstalled: 'No generated unit files were found.',
      failureCommand: 'A systemctl command failed.',
      failureRemove: 'Some generated files could not be removed.',
      failureGeneric: 'The Host reported a failure.',
    }

    const zh = {
      nav: 'Systemd 服务',
      title: 'Systemd 服务',
      intro: '把当前 dsh web 运行在 socket 激活的 systemd 服务中。就绪通知、状态与空闲退出都通过 systemd-notify 命令完成，不加载 libsystemd 库。',
      loading: '正在读取服务状态…',
      refresh: '刷新',
      statusTitle: '当前状态',
      modeLabel: '运行方式',
      modeService: 'systemd 服务',
      modeNotService: '非服务模式',
      modeServiceHint: '本进程由 systemd 启动',
      modeNotServiceHint: '在这里依然可以安装与控制这些 unit；这只是说明当前会话本身不是该 unit。',
      modeProcess: '进程',
      socketLabel: '套接字单元',
      serviceLabel: '服务单元',
      installedLabel: '已安装文件',
      installedYes: '已安装',
      installedNo: '未安装',
      installedPartial: '不完整',
      idleLabel: '空闲退出',
      idleEnabled: '已启用',
      idleDisabled: '已禁用',
      idleQuiet: '无客户端且无工作，已空闲 {idle}s / {timeout}s',
      idlePausedClient: '已暂停：有浏览器客户端连接',
      idlePausedWork: '已暂停：Agent 正在工作',
      idleNotService: '非服务模式下不生效',
      idleStopsIn: '{left}s 后退出',
      clientsLabel: '浏览器客户端',
      clientsYes: '已连接',
      clientsNo: '无',
      workLabel: 'Agent 工作',
      workBusy: '运行中',
      workIdle: '空闲',
      relayLabel: '套接字转发',
      relayActive: '端口 {public} 转发到 {target}',
      relayDirect: '直接监听公网端口',
      urlLabel: '访问地址',
      settingsTitle: '安装设置',
      scopeLabel: '作用域',
      scopeSystem: '系统',
      scopeUser: '用户',
      scopeSystemHint: '系统级 unit 需要 root，并对整机生效：/usr/local/lib/systemd/system。',
      scopeUserHint: '用户级 unit 只对当前账号生效：/usr/local/lib/systemd/user。',
      hostLabel: '监听地址',
      hostHint: '必须是本机某个具体地址；dsh web 拒绝通配地址。',
      portLabel: '端口',
      trustedLabel: '受信任主机',
      trustedHint: '每行一个 authority，例如 app.example 或 app.example:8443。经由代理以其他域名访问时需要。',
      autoExitLabel: '空闲时退出',
      autoExitHint: '当既没有浏览器客户端、也没有 Agent 工作时退出服务。socket 保持启用，下一次请求会重新启动它。',
      idleTimeoutLabel: '空闲超时（秒）',
      workdirLabel: '工作目录',
      workdirHint: '服务启动时所在的绝对路径。',
      save: '保存设置',
      saving: '保存中…',
      install: '安装服务',
      installing: '安装中…',
      uninstall: '卸载',
      uninstalling: '卸载中…',
      confirmUninstall: '再次点击以移除这些 unit',
      controlTitle: '控制',
      socketGroup: '套接字',
      serviceGroup: '服务',
      start: '启动',
      stop: '停止',
      restart: '重启',
      enable: '启用',
      disable: '禁用',
      busy: '处理中…',
      waitingRestart: '正在等待服务重新启动…',
      startHint: '启动套接字时会自动发起一次连接，systemd 因此立即拉起服务，无需等到浏览器请求。',
      selfWarning: '当前 dsh 正是运行中的服务：停止、重启或卸载会中断本连接。',
      armSelf: '再次点击以继续',
      noUnits: '请先安装服务。unit 存在之前控制按钮保持禁用。',
      logTitle: '最近操作',
      saved: '设置已保存。重新安装后才会写入 unit。',
      installed: '服务已安装。',
      uninstalled: '服务已移除。',
      nextStep: '下一步：启动套接字，然后打开 {url}。',
      loadFailed: '无法读取服务状态。',
      actionFailed: '操作失败。',
      unsupported: '当前主机上没有 systemd。',
      unsupportedHint: '本页面用于安装 systemd unit，需要 Linux 与运行中的 systemd。上面的信息仍描述上一次安装。',
      filesTitle: '已安装文件',
      roleService: '服务单元',
      roleSocket: '套接字单元',
      roleEnvironment: '环境文件',
      roleLauncher: '启动脚本',
      pendingHint: '已保存的设置与已安装的 unit 不一致，重新安装后才会生效。',
      portError: '请输入 1 到 65535 之间的整数。',
      idleError: '至少 30 秒。',
      hostError: '请输入监听地址。',
      workdirError: '请输入绝对路径。',
      reloadHint: '修改这些值后需要重新安装，unit 与环境文件才会更新。',
      envHint: '这些设置通过 EnvironmentFile= 传给服务，再由启动脚本转换成 dsh web 的参数。',
      stateActive: '运行中',
      stateInactive: '未运行',
      stateFailed: '失败',
      stateUnknown: '未知',
      stateEnabled: '已启用',
      stateDisabled: '已禁用',
      stateStatic: '静态',
      stateNotInstalled: '未安装',
      failureNeedsRoot: '安装系统级 unit 需要 root。请选择用户作用域，或以 root 运行 dsh。',
      failureNoCommand: '找不到要启动的 dsh 可执行文件。请把 dsh 加入 PATH 后重试。',
      failureWrite: 'unit 文件写入失败。',
      failureNotInstalled: '没有找到已生成的 unit 文件。',
      failureCommand: 'systemctl 命令执行失败。',
      failureRemove: '部分生成的文件无法删除。',
      failureGeneric: 'Host 报告了一个错误。',
    }

    const CSS = `
.dsd-page { display: flex; flex-direction: column; gap: 28px; width: 100%; min-width: 0; padding: 8px 0; color: var(--dsw-alias-label-primary); }
.dsd-head { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dsd-title { margin: 0; font-size: 18px; line-height: 28px; font-weight: 500; }
.dsd-intro { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsd-card { min-width: 0; padding: 14px 16px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.dsd-cardHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 4px; }
.dsd-cardTitle { margin: 0; font-size: 13px; line-height: 22px; font-weight: 500; }
.dsd-cardHint { margin: 2px 0 6px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-row { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 9px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l2); font-size: 13px; line-height: 20px; }
.dsd-row:last-child { border-bottom: none; }
.dsd-name { color: var(--dsw-alias-label-secondary); flex: none; }
.dsd-value { min-width: 0; text-align: right; overflow-wrap: anywhere; }
.dsd-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.dsd-chip { display: inline-flex; align-items: center; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); white-space: nowrap; }
.dsd-chip[data-tone="ok"] { border-color: var(--dsw-alias-state-success-primary); }
.dsd-chip[data-tone="warn"] { border-color: var(--dsw-alias-state-warn-primary); }
.dsd-chip[data-tone="bad"] { border-color: var(--dsw-alias-state-error-primary); }
.dsd-chip[data-tone="idle"] { border-color: var(--dsw-alias-state-idle-primary); }
.dsd-note { display: block; margin-top: 3px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px 16px; margin-top: 10px; }
.dsd-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dsd-fieldFull { grid-column: 1 / -1; }
.dsd-fieldLabel { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-hint { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-error { font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }
.dsd-input, .dsd-textarea { box-sizing: border-box; width: 100%; min-height: 32px; font: inherit; font-size: 13px; line-height: 20px; padding: 5px 8px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; }
.dsd-textarea { min-height: 62px; resize: vertical; }
.dsd-input:disabled, .dsd-textarea:disabled { opacity: 0.6; cursor: default; }
.dsd-input[aria-invalid="true"], .dsd-textarea[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }
.dsd-input:focus-visible, .dsd-textarea:focus-visible, .dsd-btn:focus-visible, .dsd-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsd-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
.dsd-btn { font: inherit; font-size: 13px; line-height: 20px; min-height: 28px; padding: 3px 12px; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; cursor: pointer; }
.dsd-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dsd-btn:disabled { opacity: 0.55; cursor: default; }
.dsd-btn[data-tone="primary"] { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsd-btn[data-tone="danger"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dsd-switchRow { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 10px 0 2px; }
.dsd-switch { flex: none; position: relative; width: 36px; height: 20px; padding: 0; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-border-l2); cursor: pointer; }
.dsd-switch[data-on="true"] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsd-switch:disabled { opacity: 0.55; cursor: default; }
.dsd-knob { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-bg-base); transition: transform 120ms ease; }
.dsd-switch[data-on="true"] .dsd-knob { transform: translateX(16px); }
.dsd-banner { padding: 8px 12px; border-radius: 8px; font-size: 13px; line-height: 20px; border: 0.5px solid var(--dsw-alias-border-l2); }
.dsd-banner[data-tone="bad"] { border-color: var(--dsw-alias-state-error-primary); }
.dsd-banner[data-tone="warn"] { border-color: var(--dsw-alias-state-warn-primary); }
.dsd-banner[data-tone="ok"] { border-color: var(--dsw-alias-state-success-primary); }
.dsd-log { margin: 8px 0 0; padding: 8px 10px; max-height: 180px; overflow: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dsd-files { margin: 6px 0 0; padding: 0; list-style: none; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsd-files li { overflow-wrap: anywhere; }
.dsd-group { min-width: 0; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; }
.dsd-group + .dsd-group { margin-top: 10px; }
.dsd-groupLabel { margin: 0 0 2px; font-size: 12px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsd-group .dsd-actions { margin-top: 8px; }
@media (max-width: 560px) {
  .dsd-grid { grid-template-columns: minmax(0, 1fr); }
  .dsd-row { flex-direction: column; align-items: flex-start; gap: 2px; }
  .dsd-value { text-align: left; }
  .dsd-group .dsd-actions { gap: 6px; }
}
`

    /** One styled chip. */
    function Chip(text, tone) {
      return h('span', { className: 'dsd-chip', 'data-tone': tone ?? 'none' }, text)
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
        case '':
        case undefined:
        case null:
          return t('stateNotInstalled')
        default: return String(state)
      }
    }

    function unitTone(state) {
      if (state === 'active' || state === 'enabled') return 'ok'
      if (state === 'failed') return 'bad'
      if (state === 'inactive' || state === 'disabled' || state === 'not-found') return 'idle'
      return 'none'
    }

    /** Translate one Host failure code, keeping the raw text as detail. */
    function failureText(t, failure) {
      const code = typeof failure?.code === 'string' ? failure.code : ''
      const known = {
        'systemd/needs-root': 'failureNeedsRoot',
        'systemd/no-command': 'failureNoCommand',
        'systemd/write-failed': 'failureWrite',
        'systemd/not-installed': 'failureNotInstalled',
        'systemd/command-failed': 'failureCommand',
        'systemd/bad-action': 'failureGeneric',
        'systemd/remove-failed': 'failureRemove',
        'systemd/unknown-endpoint': 'failureGeneric',
      }[code]
      const head = known === undefined ? t('failureGeneric') : t(known)
      const detail = typeof failure?.message === 'string' ? failure.message : ''
      return detail === '' || detail === head ? head : `${head}\n${detail}`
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
      const [armed, setArmed] = React.useState('')
      const dirtyRef = React.useRef(false)
      const mountedRef = React.useRef(true)

      React.useEffect(() => () => { mountedRef.current = false }, [])

      // The form edits remembered settings; a refresh never overwrites unsaved edits.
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

      const refresh = React.useCallback(async (silent) => {
        try {
          const value = await call('status', null)
          if (!mountedRef.current) return
          setState(current => ({ ...current, phase: 'ready', status: value, error: null }))
          applyStatus(value)
        } catch (error) {
          if (!mountedRef.current || silent) return
          setState(current => ({ ...current, phase: 'error', error: error instanceof Error ? error.message : String(error) }))
        }
      }, [call, applyStatus])

      React.useEffect(() => {
        void refresh(false)
        const timer = setInterval(() => { void refresh(true) }, 15000)
        return () => clearInterval(timer)
      }, [refresh])

      React.useEffect(() => {
        if (armed === '') return undefined
        const timer = setTimeout(() => setArmed(''), 6000)
        return () => clearTimeout(timer)
      }, [armed])

      const status = state.status
      const isService = status?.process?.isService === true
      const supported = status?.platform?.systemd === true

      const draft = draftState ?? (status === null ? null : {
        scope: status.options.scope,
        host: status.options.host,
        port: String(status.options.port),
        trustedHosts: status.options.trustedHosts.join('\n'),
        autoExit: status.options.autoExit,
        idleTimeoutSeconds: String(status.options.idleTimeoutSeconds),
        workdir: status.options.workdir,
      })

      const errors = {}
      if (draft !== null) {
        const port = Number(String(draft.port).trim())
        if (!/^\d+$/.test(String(draft.port).trim()) || port < 1 || port > 65535) errors.port = t('portError')
        const idle = Number(String(draft.idleTimeoutSeconds).trim())
        if (!/^\d+$/.test(String(draft.idleTimeoutSeconds).trim()) || idle < 30 || idle > 86400) errors.idle = t('idleError')
        if (draft.host.trim() === '') errors.host = t('hostError')
        if (!draft.workdir.trim().startsWith('/')) errors.workdir = t('workdirError')
      }
      const invalid = Object.keys(errors).length > 0

      const payload = () => ({
        scope: draft.scope,
        host: draft.host.trim(),
        port: Number(draft.port),
        trustedHosts: draft.trustedHosts.split('\n').map(line => line.trim()).filter(Boolean),
        autoExit: draft.autoExit,
        idleTimeoutSeconds: Number(draft.idleTimeoutSeconds),
        workdir: draft.workdir.trim(),
      })

      /** Poll until the Host answers again; used when an action targets this process. */
      const waitForReturn = React.useCallback(async (finalNotice) => {
        for (let attempt = 0; attempt < 40; attempt += 1) {
          await new Promise(resolve => setTimeout(resolve, 1500))
          if (!mountedRef.current) return false
          try {
            const value = await call('status', null)
            if (!mountedRef.current) return false
            applyStatus(value)
            setState(current => ({ ...current, phase: 'ready', status: value, busy: '', error: null, notice: finalNotice }))
            return true
          } catch {
            /* still down */
          }
        }
        if (mountedRef.current) {
          setState(current => ({ ...current, busy: '', error: `${t('actionFailed')} ${t('waitingRestart')}` }))
        }
        return false
      }, [call, applyStatus, t])

      const perform = React.useCallback(async (endpoint, body, busyKey, notice, selfTarget) => {
        setArmed('')
        setState(current => ({ ...current, busy: busyKey, error: null, notice: null }))
        try {
          const value = await call(endpoint, body)
          dirtyRef.current = false
          setDirty(false)
          if (!mountedRef.current) return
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
          if (!mountedRef.current) return
          if (selfTarget === true) {
            setState(current => ({ ...current, busy: busyKey, notice: t('waitingRestart'), error: null }))
            await waitForReturn(notice ?? t('installed'))
            return
          }
          const failure = error?.failure ?? (error instanceof Error ? { message: error.message } : {})
          const log = Array.isArray(failure?.details?.log) ? failure.details.log : []
          setState(current => ({
            ...current,
            busy: '',
            error: `${t('actionFailed')} ${failureText(t, failure)}`,
            log,
          }))
        }
      }, [call, applyStatus, t, waitForReturn])

      const edit = (patch) => {
        dirtyRef.current = true
        setDirty(true)
        setDraft(current => ({ ...(current ?? draft), ...patch }))
      }

      const running = state.busy !== ''

      if (state.phase === 'loading') {
        return h('div', { className: 'dsd-page' },
          h('style', null, CSS),
          h('h2', { className: 'dsd-title' }, t('title')),
          h('p', { className: 'dsd-intro' }, t('loading')))
      }
      if (status === null || draft === null) {
        return h('div', { className: 'dsd-page' },
          h('style', null, CSS),
          h('h2', { className: 'dsd-title' }, t('title')),
          h('div', { className: 'dsd-banner', 'data-tone': 'bad', role: 'status', 'aria-live': 'polite' }, `${t('loadFailed')} ${state.error ?? ''}`),
          h('div', { className: 'dsd-actions' }, h('button', { className: 'dsd-btn', type: 'button', onClick: () => { void refresh(false) } }, t('refresh'))))
      }

      const process = status.process
      const applied = status.applied ?? status.options
      const install = status.install ?? {}
      const idle = status.idle ?? {}
      const installed = install.installed === true
      const partial = install.partial === true
      const socket = status.socket ?? {}
      const service = status.service ?? {}
      const socketActive = socket.activeState === 'active'
      const idleCopy = idle.hasClient
        ? t('idlePausedClient')
        : idle.busy
          ? t('idlePausedWork')
          : `${t('idleQuiet', { idle: idle.idleSeconds, timeout: idle.timeoutSeconds })} · ${t('idleStopsIn', { left: idle.exitIn })}`

      const cards = []

      // ---- status -------------------------------------------------------
      const statusRow = (name, value) => h('div', { className: 'dsd-row', key: name },
        h('span', { className: 'dsd-name' }, name),
        h('span', { className: 'dsd-value' }, value))

      cards.push(h('section', { className: 'dsd-card', key: 'status' },
        h('div', { className: 'dsd-cardHead' },
          h('h3', { className: 'dsd-cardTitle' }, t('statusTitle')),
          h('button', {
            className: 'dsd-btn', type: 'button', disabled: running,
            onClick: () => { void refresh(false) },
          }, t('refresh'))),
        statusRow(t('modeLabel'), h('span', null,
          Chip(isService ? t('modeService') : t('modeNotService'), isService ? 'ok' : 'idle'),
          h('span', { className: 'dsd-note' }, isService ? t('modeServiceHint') : t('modeNotServiceHint')))),
        statusRow(t('modeProcess'), h('span', { className: 'dsd-mono' }, [
          `pid ${format(process.pid)}`,
          process.cgroupUnit === null ? null : process.cgroupUnit,
          process.invocationId === null ? null : `invocation ${String(process.invocationId).slice(0, 8)}`,
        ].filter(Boolean).join(' · '))),
        statusRow(t('socketLabel'), h('span', null,
          Chip(stateLabel(t, socket.activeState), unitTone(socket.activeState)),
          ' ',
          Chip(stateLabel(t, socket.unitFileState), unitTone(socket.unitFileState)),
          h('span', { className: 'dsd-mono dsd-note' }, `${t('portLabel')} ${format(applied.port)}`),
          socket.error ? h('span', { className: 'dsd-note' }, socket.error) : null)),
        statusRow(t('serviceLabel'), h('span', null,
          Chip(stateLabel(t, service.activeState), unitTone(service.activeState)),
          ' ',
          Chip(stateLabel(t, service.unitFileState), unitTone(service.unitFileState)),
          service.mainPid ? h('span', { className: 'dsd-mono dsd-note' }, `pid ${service.mainPid}`) : null,
          service.error ? h('span', { className: 'dsd-note' }, service.error) : null)),
        statusRow(t('installedLabel'), h('span', null,
          Chip(installed ? t('installedYes') : partial ? t('installedPartial') : t('installedNo'), installed ? 'ok' : partial ? 'warn' : 'idle'),
          h('span', { className: 'dsd-mono dsd-note' }, format(install.dir)),
          !installed && Array.isArray(install.missing) && install.missing.length > 0
            ? h('span', { className: 'dsd-note' }, install.missing.map(role => t(`role${role[0].toUpperCase()}${role.slice(1)}`)).join(', '))
            : null)),
        statusRow(t('urlLabel'), h('span', { className: 'dsd-mono' }, format(status.publicUrl))),
        statusRow(t('relayLabel'), process.relay
          ? t('relayActive', { public: process.relay.publicPort, target: process.relay.targetPort })
          : t('relayDirect')),
        statusRow(t('idleLabel'), isService
          ? h('span', null,
              Chip(idle.autoExit ? t('idleEnabled') : t('idleDisabled'), idle.autoExit ? 'ok' : 'idle'),
              h('span', { className: 'dsd-note' }, idleCopy))
          : h('span', { className: 'dsd-note' }, t('idleNotService'))),
        statusRow(t('clientsLabel'), Chip(idle.hasClient ? t('clientsYes') : t('clientsNo'), idle.hasClient ? 'ok' : 'idle')),
        statusRow(t('workLabel'), Chip(idle.busy ? t('workBusy') : t('workIdle'), idle.busy ? 'warn' : 'idle')),
      ))

      // ---- messages -----------------------------------------------------
      const messages = []
      if (!supported) {
        messages.push(h('div', { className: 'dsd-banner', key: 'unsupported', 'data-tone': 'warn', role: 'status', 'aria-live': 'polite' },
          h('div', null, t('unsupported')),
          h('div', { className: 'dsd-hint' }, t('unsupportedHint'))))
      }
      if (state.error !== null) {
        messages.push(h('div', { className: 'dsd-banner', key: 'error', 'data-tone': 'bad', role: 'status', 'aria-live': 'polite' },
          String(state.error).split('\n').map((line, index) => h('div', { key: `e${index}` }, line))))
      }
      if (state.notice !== null) {
        messages.push(h('div', { className: 'dsd-banner', key: 'notice', 'data-tone': 'ok', role: 'status', 'aria-live': 'polite' }, state.notice))
      }
      for (const [index, warning] of (state.warnings ?? []).entries()) {
        messages.push(h('div', { className: 'dsd-banner', key: `warn${index}`, 'data-tone': 'warn', role: 'status', 'aria-live': 'polite' }, warning))
      }

      // ---- install settings ---------------------------------------------
      const field = (key, label, control, hint, options = {}) => {
        const id = `dsd-${key}`
        const hintId = `${id}-hint`
        const errorId = `${id}-error`
        return h('div', { className: `dsd-field${options.full ? ' dsd-fieldFull' : ''}`, key },
          h('label', { className: 'dsd-fieldLabel', htmlFor: id }, label),
          control(id, hintId, errorId),
          options.error ? h('span', { className: 'dsd-error', id: errorId, role: 'alert' }, options.error) : null,
          hint === null || hint === undefined ? null : h('span', { className: 'dsd-hint', id: hintId }, hint))
      }

      cards.push(h('section', { className: 'dsd-card', key: 'settings' },
        h('h3', { className: 'dsd-cardTitle' }, t('settingsTitle')),
        h('div', { className: 'dsd-grid' },
          field('scope', t('scopeLabel'), (id, hintId) => h('select', {
            className: 'dsd-input', id, value: draft.scope, disabled: running,
            'aria-describedby': hintId,
            onChange: event => edit({ scope: event.target.value }),
          },
            h('option', { value: 'system' }, t('scopeSystem')),
            h('option', { value: 'user' }, t('scopeUser'))),
            draft.scope === 'user' ? t('scopeUserHint') : t('scopeSystemHint'), { full: true }),
          field('host', t('hostLabel'), (id, hintId, errorId) => h('input', {
            className: 'dsd-input', id, type: 'text', value: draft.host, spellCheck: false, disabled: running,
            'aria-describedby': errors.host ? `${hintId} ${errorId}` : hintId,
            'aria-invalid': errors.host ? 'true' : 'false',
            onChange: event => edit({ host: event.target.value }),
          }), t('hostHint'), { error: errors.host }),
          field('port', t('portLabel'), (id, hintId, errorId) => h('input', {
            className: 'dsd-input', id, type: 'number', min: 1, max: 65535, value: draft.port, disabled: running,
            'aria-describedby': errors.port ? errorId : undefined,
            'aria-invalid': errors.port ? 'true' : 'false',
            onChange: event => edit({ port: event.target.value }),
          }), null, { error: errors.port }),
          field('trusted', t('trustedLabel'), (id, hintId) => h('textarea', {
            className: 'dsd-textarea', id, value: draft.trustedHosts, spellCheck: false, rows: 3, disabled: running,
            'aria-describedby': hintId,
            onChange: event => edit({ trustedHosts: event.target.value }),
          }), t('trustedHint'), { full: true }),
          field('idle', t('idleTimeoutLabel'), (id, hintId, errorId) => h('input', {
            className: 'dsd-input', id, type: 'number', min: 30, max: 86400, value: draft.idleTimeoutSeconds,
            disabled: running || !draft.autoExit,
            'aria-describedby': errors.idle ? errorId : undefined,
            'aria-invalid': errors.idle ? 'true' : 'false',
            onChange: event => edit({ idleTimeoutSeconds: event.target.value }),
          }), null, { error: errors.idle }),
          field('workdir', t('workdirLabel'), (id, hintId, errorId) => h('input', {
            className: 'dsd-input', id, type: 'text', value: draft.workdir, spellCheck: false, disabled: running,
            'aria-describedby': errors.workdir ? `${hintId} ${errorId}` : hintId,
            'aria-invalid': errors.workdir ? 'true' : 'false',
            onChange: event => edit({ workdir: event.target.value }),
          }), t('workdirHint'), { error: errors.workdir })),
        h('div', { className: 'dsd-switchRow' },
          h('span', { className: 'dsd-field' },
            h('span', { className: 'dsd-fieldLabel' }, t('autoExitLabel')),
            h('span', { className: 'dsd-hint' }, t('autoExitHint'))),
          h('button', {
            type: 'button', role: 'switch', className: 'dsd-switch',
            'aria-checked': draft.autoExit ? 'true' : 'false',
            'aria-label': t('autoExitLabel'),
            'data-on': draft.autoExit ? 'true' : 'false',
            disabled: running,
            onClick: () => edit({ autoExit: !draft.autoExit }),
          }, h('span', { className: 'dsd-knob' }))),
        status.pending
          ? h('p', { className: 'dsd-hint', role: 'status' }, t('pendingHint'))
          : null,
        h('div', { className: 'dsd-actions' },
          h('button', {
            className: 'dsd-btn', type: 'button', disabled: running || !dirty || invalid || !supported,
            onClick: () => { void perform('save-options', payload(), 'save', t('saved')) },
          }, state.busy === 'save' ? t('saving') : t('save')),
          h('button', {
            className: 'dsd-btn', type: 'button', 'data-tone': 'primary',
            disabled: running || invalid || !supported,
            onClick: () => { void perform('install', payload(), 'install', t('installed')) },
          }, state.busy === 'install' ? t('installing') : t('install'))),
        installed
          ? h('div', { className: 'dsd-group', style: { marginTop: '12px' } },
              h('p', { className: 'dsd-groupLabel' }, t('uninstall')),
              h('p', { className: 'dsd-hint' }, isService ? t('selfWarning') : t('reloadHint')),
              h('div', { className: 'dsd-actions' },
                h('button', {
                  className: 'dsd-btn', type: 'button', 'data-tone': 'danger',
                  disabled: running || !supported,
                  onClick: () => {
                    if (armed !== 'uninstall') {
                      setArmed('uninstall')
                      return
                    }
                    void perform('uninstall', { scope: draft.scope }, 'uninstall', t('uninstalled'), isService)
                  },
                }, state.busy === 'uninstall'
                  ? t('uninstalling')
                  : armed === 'uninstall' ? t('confirmUninstall') : t('uninstall'))))
          : null,
        h('p', { className: 'dsd-hint' }, t('reloadHint')),
      ))

      // ---- controls ------------------------------------------------------
      const controlButton = (group, action, label) => h('button', {
        className: 'dsd-btn',
        type: 'button',
        key: `${group}-${action}`,
        disabled: running || !installed || !supported,
        onClick: () => {
          const key = `${group}:${action}`
          const affectsSelf = isService && (action === 'stop' || action === 'restart')
            && (group === 'service' || group === 'socket')
          if (affectsSelf && armed !== key) {
            setArmed(key)
            return
          }
          void perform('control', { target: group, action }, key, null, affectsSelf)
        },
      }, state.busy === `${group}:${action}`
        ? t('busy')
        : armed === `${group}:${action}` ? t('armSelf') : label)

      cards.push(h('section', { className: 'dsd-card', key: 'controls' },
        h('h3', { className: 'dsd-cardTitle' }, t('controlTitle')),
        h('p', { className: 'dsd-cardHint' }, t('startHint')),
        installed && !socketActive
          ? h('p', { className: 'dsd-hint', role: 'status' }, t('nextStep', { url: status.publicUrl }))
          : null,
        installed ? null : h('p', { className: 'dsd-hint' }, t('noUnits')),
        h('div', { className: 'dsd-group' },
          h('p', { className: 'dsd-groupLabel' }, `${t('socketGroup')} · ${stateLabel(t, socket.activeState)}`),
          h('div', { className: 'dsd-actions' },
            controlButton('socket', 'start', t('start')),
            controlButton('socket', 'stop', t('stop')),
            controlButton('socket', 'restart', t('restart')),
            controlButton('socket', 'enable', t('enable')),
            controlButton('socket', 'disable', t('disable')))),
        h('div', { className: 'dsd-group' },
          h('p', { className: 'dsd-groupLabel' }, `${t('serviceGroup')} · ${stateLabel(t, service.activeState)}`),
          h('div', { className: 'dsd-actions' },
            controlButton('service', 'start', t('start')),
            controlButton('service', 'stop', t('stop')),
            controlButton('service', 'restart', t('restart')),
            controlButton('service', 'enable', t('enable')),
            controlButton('service', 'disable', t('disable')))),
        isService ? h('p', { className: 'dsd-hint' }, t('selfWarning')) : null,
      ))

      // ---- installed files ----------------------------------------------
      if (Array.isArray(install.files) && install.files.length > 0) {
        cards.push(h('section', { className: 'dsd-card', key: 'files' },
          h('h3', { className: 'dsd-cardTitle' }, t('filesTitle')),
          h('ul', { className: 'dsd-files' }, install.files.map(file =>
            h('li', { key: file.path },
              h('span', null, `${file.exists ? '✓' : '✗'} ${t(`role${file.role[0].toUpperCase()}${file.role.slice(1)}`)}: `),
              h('span', { className: 'dsd-mono' }, file.path)))),
          h('p', { className: 'dsd-hint' }, t('envHint'))))
      }

      // ---- log -----------------------------------------------------------
      if ((state.log ?? []).length > 0) {
        cards.push(h('section', { className: 'dsd-card', key: 'log' },
          h('h3', { className: 'dsd-cardTitle' }, t('logTitle')),
          h('pre', { className: 'dsd-log' }, state.log.join('\n'))))
      }

      return h('div', { className: 'dsd-page' },
        h('style', null, CSS),
        h('div', { className: 'dsd-head' },
          h('h2', { className: 'dsd-title' }, t('title')),
          h('p', { className: 'dsd-intro' }, t('intro'))),
        ...messages,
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
            const error = new Error(result.error?.message ?? result.error?.code ?? `request ${endpoint} failed`)
            error.failure = result.error
            throw error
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
