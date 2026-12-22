/**
 * Browser half of the systemd integration: one Settings page that reports
 * whether this Harness runs as the service, whether the socket is enabled, and
 * offers install / uninstall / unit control.
 *
 * Document-relative bundle (the deployment's Client module format): plain React
 * from the shared module table, no Harness Client package imported as a value.
 */
window.__ModuleLoader__.load({
  id: '@gongt/dsh-systemd-service',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const CHANNEL = '/dsh-systemd'
    const READY_PATH = '/dsh-systemd/ready'
    const NS = 'settings.systemd'

    const en = {
      nav: 'Systemd service',
      title: 'Systemd service',
      intro: 'Runs this dsh web as a systemd service and manages it here.',
      loading: 'Reading the service state…',
      refresh: 'Refresh',
      statusTitle: 'Current state',
      modeLabel: 'Running as',
      modeService: 'systemd service',
      modeNotService: 'not the service',
      serviceLabel: 'Service',
      socketLabel: 'Socket',
      installedLabel: 'Location',
      installedNo: 'not installed',
      installedPartial: 'incomplete',
      idleLabel: 'Idle exit',
      idleEnabled: 'enabled',
      idleDisabled: 'disabled',
      idleNotService: '—',
      loadLabel: 'Load',
      loadClientOn: 'client connected',
      loadClientOff: 'no client',
      loadWorkOn: 'agent running',
      loadWorkOff: 'idle',
      urlLabel: 'Address',
      settingsTitle: 'Install settings',
      scopeLabel: 'Scope',
      scopeSystem: 'System',
      scopeUser: 'User',
      scopeSystemHint: 'System: /usr/local/lib/systemd/system',
      scopeUserHint: 'Users: /usr/local/lib/systemd/user',
      listenLabel: 'Listen on',
      listenHint: 'host:port, or an absolute path for a unix socket. Several entries are allowed.',
      listenAdd: 'Add address',
      listenRemove: 'Remove',
      listenError: 'Use host:port or an absolute unix socket path.',
      internalPortLabel: 'dsh port',
      internalPortHint: 'Loopback port dsh web binds; the proxy forwards into it.',
      internalPortError: 'Enter a port from 1 to 65535.',
      internalPortConflict: 'Must differ from every listen port.',
      proxyLabel: 'Proxy',
      channelLabel: 'Channel',
      channelReady: 'registered',
      channelFailed: 'registration failed',
      channelWaiting: 'waiting',
      guestLabel: 'Token-free entry',
      guestHint: '/guest signs any reachable visitor in; bookmark it for quick access.',
      entryLabel: 'Login link',
      entryHint: 'Contains this process login token; opening it signs this browser in.',
      copy: 'Copy',
      copied: 'Copied',
      appliedListenLabel: 'Listening',
      trustedLabel: 'Trusted hosts',
      trustedHint: 'One authority per line, e.g. app.example:8443.',
      autoExitLabel: 'Stop when idle',
      autoExitHint: 'No client and no Agent work: stop and wait for the next request.',
      idleTimeoutLabel: 'Idle timeout (seconds)',
      workdirLabel: 'Working directory',
      workdirHint: 'Absolute path the service starts in.',
      save: 'Save settings',
      saving: 'Saving…',
      install: 'Install service',
      installing: 'Installing…',
      uninstall: 'Uninstall',
      uninstalling: 'Removing…',
      confirmUninstall: 'Click again',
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
      selfWarning: 'This dsh is the running service: stopping, restarting or removing it ends this connection.',
      armSelf: 'Click again to continue',
      logTitle: 'Last actions',
      saved: 'Saved.',
      installed: 'Service installed.',
      uninstalled: 'Service removed.',
      loadFailed: 'Could not read the service state.',
      actionFailed: 'The action failed.',
      unsupported: 'systemd is not available on this host.',
      unsupportedHint: 'Requires Linux with systemd.',
      filesTitle: 'Installed files',
      roleService: 'service',
      roleProxy: 'proxy',
      roleSocket: 'socket',
      roleEnvironment: 'environment',
      roleLauncher: 'launcher',
      roleFixZod: 'zod fix script',
      pendingHint: 'Changed settings are not in the units yet.',
      idleError: 'Enter at least 30 seconds.',
      workdirError: 'Enter an absolute path.',
      reloadHint: 'Reinstall to apply changed values.',
      stateActive: 'active',
      stateInactive: 'inactive',
      stateFailed: 'failed',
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
      hostChannelMissing: 'The Host half did not register its channel. Read ~/.dsh/data/systemd-service/host.log, then restart DSH.',
    }

    const zh = {
      nav: 'Systemd 服务',
      title: 'Systemd 服务',
      intro: '把当前 dsh web 交给 systemd 运行，并在这里管理它。',
      loading: '正在读取服务状态…',
      refresh: '刷新',
      statusTitle: '当前状态',
      modeLabel: '运行方式',
      modeService: 'systemd 服务',
      modeNotService: '非服务模式',
      serviceLabel: '服务',
      socketLabel: '套接字',
      installedLabel: '位置',
      installedNo: '未安装',
      installedPartial: '不完整',
      idleLabel: '空闲退出',
      idleEnabled: '已启用',
      idleDisabled: '已禁用',
      idleNotService: '—',
      loadLabel: '负载',
      loadClientOn: '有客户端',
      loadClientOff: '无客户端',
      loadWorkOn: 'Agent 运行中',
      loadWorkOff: '空闲',
      urlLabel: '地址',
      settingsTitle: '安装设置',
      scopeLabel: '作用域',
      scopeSystem: '系统',
      scopeUser: '用户',
      scopeSystemHint: '系统：/usr/local/lib/systemd/system',
      scopeUserHint: '用户：/usr/local/lib/systemd/user',
      listenLabel: '监听地址',
      listenHint: 'host:port，或 unix socket 的绝对路径；可添加多条。',
      listenAdd: '添加地址',
      listenRemove: '移除',
      listenError: '请填 host:port 或 unix socket 绝对路径。',
      internalPortLabel: 'dsh 端口',
      internalPortHint: 'dsh web 绑定的本地端口，由代理转发到此。',
      internalPortError: '请填 1–65535。',
      internalPortConflict: '不能与任何监听端口相同。',
      proxyLabel: '代理',
      channelLabel: '通道',
      channelReady: '已注册',
      channelFailed: '注册失败',
      channelWaiting: '等待中',
      guestLabel: '免 token 入口',
      guestHint: '/guest 会为任何能访问到的人直接登录，可直接收藏该地址。',
      entryLabel: '登录链接',
      entryHint: '含本次进程的登录令牌，打开即完成本浏览器登录。',
      copy: '复制',
      copied: '已复制',
      appliedListenLabel: '监听',
      trustedLabel: '受信任主机',
      trustedHint: '每行一个 authority，例如 app.example:8443。',
      autoExitLabel: '空闲时退出',
      autoExitHint: '无客户端且无 Agent 工作时退出，等待下一次请求。',
      idleTimeoutLabel: '空闲超时（秒）',
      workdirLabel: '工作目录',
      workdirHint: '服务启动时所在的绝对路径。',
      save: '保存设置',
      saving: '保存中…',
      install: '安装服务',
      installing: '安装中…',
      uninstall: '卸载',
      uninstalling: '卸载中…',
      confirmUninstall: '再次点击',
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
      selfWarning: '当前 dsh 正是运行中的服务：停止、重启或卸载会中断本连接。',
      armSelf: '再次点击以继续',
      logTitle: '最近操作',
      saved: '已保存。',
      installed: '服务已安装。',
      uninstalled: '服务已移除。',
      loadFailed: '无法读取服务状态。',
      actionFailed: '操作失败。',
      unsupported: '当前主机上没有 systemd。',
      unsupportedHint: '需要 Linux 与 systemd。',
      filesTitle: '已安装文件',
      roleService: '服务单元',
      roleProxy: '代理单元',
      roleSocket: '套接字单元',
      roleEnvironment: '环境文件',
      roleLauncher: '启动脚本',
      roleFixZod: 'zod 修复脚本',
      pendingHint: '有改动尚未写入 unit。',
      idleError: '至少 30 秒。',
      workdirError: '请输入绝对路径。',
      reloadHint: '修改后需重新安装才会生效。',
      stateActive: '运行中',
      stateInactive: '未运行',
      stateFailed: '失败',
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
      hostChannelMissing: '宿主端没有注册通道。请查看 ~/.dsh/data/systemd-service/host.log，然后重启 DSH。',
    }

    const CSS = `
.dsd-page { display: flex; flex-direction: column; gap: 20px; width: 100%; min-width: 0; padding: 8px 0; color: var(--dsw-alias-label-primary); }
.dsd-head { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dsd-title { margin: 0; font-size: 18px; line-height: 28px; font-weight: 500; }
.dsd-intro { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsd-card { min-width: 0; padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.dsd-cardHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 2px; }
.dsd-cardTitle { margin: 0; font-size: 13px; line-height: 22px; font-weight: 500; }
.dsd-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l1); font-size: 13px; line-height: 20px; }
.dsd-row:last-child { border-bottom: none; }
.dsd-name { color: var(--dsw-alias-label-secondary); flex: none; }
.dsd-value { min-width: 0; text-align: right; white-space: nowrap; }
.dsd-clip { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; }
.dsd-entry { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; min-width: 0; }
.dsd-entry .dsd-clip { flex: 0 1 auto; min-width: 0; color: var(--dsw-alias-brand-primary); text-decoration: none; }
.dsd-entry .dsd-clip:hover { text-decoration: underline; }
.dsd-entry .dsd-btn { flex: none; }
.dsd-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.dsd-chip { display: inline-flex; align-items: center; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); white-space: nowrap; }
.dsd-chip[data-tone="ok"] { border-color: var(--dsw-alias-state-success-primary); }
.dsd-chip[data-tone="warn"] { border-color: var(--dsw-alias-state-warn-primary); }
.dsd-chip[data-tone="bad"] { border-color: var(--dsw-alias-state-error-primary); }
.dsd-chip[data-tone="idle"] { border-color: var(--dsw-alias-state-idle-primary); }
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
.dsd-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
.dsd-groupLabel + .dsd-actions { margin-top: 6px; }
.dsd-btn { font: inherit; font-size: 13px; line-height: 20px; min-height: 28px; padding: 3px 12px; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; cursor: pointer; }
.dsd-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dsd-btn:disabled { opacity: 0.55; cursor: default; }
.dsd-btn[data-tone="primary"] { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsd-btn[data-tone="danger"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dsd-btn-sm { min-height: 26px; padding: 2px 9px; font-size: 12px; }
.dsd-listen { display: flex; flex-direction: column; gap: 6px; }
.dsd-listen-row { display: flex; align-items: center; gap: 6px; }
.dsd-listen-row .dsd-input { flex: 1; min-width: 0; }
.dsd-listen-row .dsd-btn { flex: none; padding: 3px 9px; }
.dsd-listen-add { align-self: flex-start; margin-top: 2px; }
.dsd-switchRow { display: flex; flex-direction: column; gap: 3px; padding: 12px 0 2px; }
.dsd-switchLine { display: flex; align-items: center; gap: 10px; }
.dsd-switchHint { padding-left: 46px; }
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
.dsd-groupLabel { margin: 10px 0 0; font-size: 12px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsd-groupLabel:first-of-type { margin-top: 4px; }
@media (max-width: 560px) {
  .dsd-grid { grid-template-columns: minmax(0, 1fr); }
  .dsd-row { flex-direction: column; align-items: flex-start; gap: 2px; }
  .dsd-value { text-align: left; width: 100%; }
  .dsd-clip { max-width: 100%; }
  .dsd-actions { gap: 6px; }
}
`

    /** One styled chip. */
    function Chip(text, tone, title) {
      return h('span', {
        className: 'dsd-chip',
        'data-tone': tone ?? 'none',
        ...(title === undefined || title === '' ? {} : { title: String(title) }),
      }, text)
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

    /** Whether one listen entry is `host:port` or an absolute unix socket path. */
    function validEndpoint(value) {
      const entry = String(value ?? '').trim()
      if (entry === '') return false
      if (entry.includes('/')) return entry.startsWith('/') && !/\s/.test(entry)
      if (/^\d{1,5}$/.test(entry)) {
        const port = Number(entry)
        return port >= 1 && port <= 65535
      }
      const match = /^(\[[0-9a-fA-F:.]+\]|[^\s:[\]/]+):(\d{1,5})$/.exec(entry)
      if (match === null) return false
      const port = Number(match[2])
      return port >= 1 && port <= 65535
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
      const [copied, setCopied] = React.useState(false)
      const copyTimer = React.useRef(null)
      const dirtyRef = React.useRef(false)
      const mountedRef = React.useRef(true)

      React.useEffect(() => () => {
        mountedRef.current = false
        clearTimeout(copyTimer.current)
      }, [])

      // The form edits remembered settings; a refresh never overwrites unsaved edits.
      const applyStatus = React.useCallback((status) => {
        if (dirtyRef.current) return
        setDraft({
          scope: status.options.scope,
          listen: [...status.options.listen],
          internalPort: String(status.options.internalPort),
          trustedHosts: status.options.trustedHosts.join('\n'),
          autoExit: status.options.autoExit,
          guest: status.options.guest,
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
          const message = error instanceof Error ? error.message : String(error)
          setState(current => ({
            ...current,
            phase: 'error',
            error: /HTTP 405/.test(message) ? `${message}\n${t('hostChannelMissing')}` : message,
          }))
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
        listen: [...status.options.listen],
        internalPort: String(status.options.internalPort),
        trustedHosts: status.options.trustedHosts.join('\n'),
        autoExit: status.options.autoExit,
        guest: status.options.guest,
        idleTimeoutSeconds: String(status.options.idleTimeoutSeconds),
        workdir: status.options.workdir,
      })

      const errors = {}
      if (draft !== null) {
        const endpoints = draft.listen.map(entry => String(entry).trim()).filter(entry => entry !== '')
        if (endpoints.length === 0 || !endpoints.every(validEndpoint)) errors.listen = t('listenError')
        const internal = String(draft.internalPort).trim()
        const internalPort = Number(internal)
        const clash = endpoints.some(entry => !entry.includes('/')
          && Number(entry.slice(entry.lastIndexOf(':') + 1)) === internalPort)
        if (!/^\d+$/.test(internal) || internalPort < 1 || internalPort > 65535) errors.internalPort = t('internalPortError')
        else if (clash) errors.internalPort = t('internalPortConflict')
        const idle = Number(String(draft.idleTimeoutSeconds).trim())
        if (!/^\d+$/.test(String(draft.idleTimeoutSeconds).trim()) || idle < 30 || idle > 86400) errors.idle = t('idleError')
        if (!draft.workdir.trim().startsWith('/')) errors.workdir = t('workdirError')
      }
      const invalid = Object.keys(errors).length > 0

      const payload = () => ({
        scope: draft.scope,
        listen: draft.listen.map(entry => String(entry).trim()).filter(entry => entry !== ''),
        internalPort: Number(draft.internalPort),
        trustedHosts: draft.trustedHosts.split('\n').map(line => line.trim()).filter(Boolean),
        autoExit: draft.autoExit,
        guest: draft.guest,
        idleTimeoutSeconds: Number(draft.idleTimeoutSeconds),
        workdir: draft.workdir.trim(),
      })

      /**
       * Wait for the service this action restarted to answer again. The login
       * token is regenerated per process, so the authenticated status route
       * cannot be used here; the anonymous readiness probe can. Once a fresh
       * process answers, send the browser to /guest to pick up a new session.
       */
      const waitForReturn = React.useCallback(async () => {
        // Give the old process time to finish exiting before the first probe.
        await new Promise(resolve => setTimeout(resolve, 2000))
        for (let attempt = 0; attempt < 60; attempt += 1) {
          if (!mountedRef.current) return false
          const started = Date.now()
          let timer
          try {
            const controller = new AbortController()
            timer = setTimeout(() => controller.abort(), 900)
            const response = await fetch(READY_PATH, {
              method: 'GET',
              cache: 'no-store',
              credentials: 'same-origin',
              headers: { Accept: 'application/json' },
              signal: controller.signal,
            })
            clearTimeout(timer)
            timer = undefined
            if (response.ok) {
              if (!mountedRef.current) return false
              globalThis.location.replace('/guest')
              return true
            }
          } catch {
            /* still restarting */
          } finally {
            if (timer !== undefined) clearTimeout(timer)
          }
          // Keep one probe per second, measured from the start of this attempt.
          const remaining = 1000 - (Date.now() - started)
          if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining))
        }
        if (mountedRef.current) {
          setState(current => ({ ...current, busy: '', error: `${t('actionFailed')} ${t('waitingRestart')}` }))
        }
        return false
      }, [t])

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
            await waitForReturn()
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
      const setListen = (index, value) => edit({
        listen: draft.listen.map((entry, at) => (at === index ? value : entry)),
      })
      const addListen = () => edit({ listen: [...draft.listen, ''] })
      const removeListen = (index) => edit({ listen: draft.listen.filter((_, at) => at !== index) })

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

      const applied = status.applied ?? status.options
      const install = status.install ?? {}
      const idle = status.idle ?? {}
      const installed = install.installed === true
      const partial = install.partial === true
      const socket = status.socket ?? {}
      const proxy = status.proxy ?? {}
      const service = status.service ?? {}
      const socketActive = socket.activeState === 'active'

      // The listen address is not the address in the browser, so the links stay
      // path-only and let the browser resolve them against the page it is on.
      // The text shown is that same path made absolute by this page's origin
      // when the realm exposes one, and never a configured host or port.
      let pageOrigin = ''
      try {
        const origin = globalThis.location?.origin
        if (typeof origin === 'string' && origin !== '' && origin !== 'null') pageOrigin = origin
      } catch {
        pageOrigin = ''
      }
      const absolute = (target) => (pageOrigin === '' ? target : `${pageOrigin}${target}`)
      const entryToken = typeof status.entry?.token === 'string' ? status.entry.token : ''
      const entryPath = entryToken === '' ? null : `/?token=${encodeURIComponent(entryToken)}`
      const entryHref = entryPath ?? status.entry?.url ?? null
      const entryText = entryPath === null ? entryHref : absolute(entryPath)
      const guestHref = '/guest'
      const guestText = absolute('/guest')

      const cards = []

      // ---- status -------------------------------------------------------
      const statusRow = (name, value) => h('div', { className: 'dsd-row', key: name },
        h('span', { className: 'dsd-name' }, name),
        h('span', { className: 'dsd-value' }, value))
      const clipped = (text) => h('span', { className: 'dsd-mono dsd-clip', title: String(text) }, String(text))

      cards.push(h('section', { className: 'dsd-card', key: 'status' },
        h('div', { className: 'dsd-cardHead' },
          h('h3', { className: 'dsd-cardTitle' }, t('statusTitle')),
          h('button', {
            className: 'dsd-btn', type: 'button', disabled: running,
            onClick: () => { void refresh(false) },
          }, t('refresh'))),
        statusRow(t('modeLabel'), Chip(isService ? t('modeService') : t('modeNotService'), isService ? 'ok' : 'idle')),
        statusRow(t('serviceLabel'), h('span', null,
          Chip(stateLabel(t, service.activeState), unitTone(service.activeState), service.error),
          service.mainPid ? h('span', { className: 'dsd-mono' }, ` pid ${service.mainPid}`) : null)),
        statusRow(t('proxyLabel'), h('span', null,
          Chip(stateLabel(t, proxy.activeState), unitTone(proxy.activeState), proxy.error),
          proxy.mainPid ? h('span', { className: 'dsd-mono' }, ` pid ${proxy.mainPid}`) : null)),
        statusRow(t('socketLabel'), h('span', null,
          Chip(stateLabel(t, socket.activeState), unitTone(socket.activeState), socket.error),
          ' ',
          Chip(stateLabel(t, socket.unitFileState), unitTone(socket.unitFileState)))),
        statusRow(t('appliedListenLabel'), h('span', { className: 'dsd-mono dsd-clip', title: applied.listen.join('\n') },
          applied.listen.join('  ·  '))),
        statusRow(t('urlLabel'), status.publicUrl === '' ? '—' : clipped(status.publicUrl)),
        statusRow(t('entryLabel'), entryHref === null
          ? '—'
          : h('span', { className: 'dsd-entry' },
              h('a', {
                className: 'dsd-mono dsd-clip',
                href: entryHref,
                target: '_blank',
                rel: 'noreferrer',
                title: `${t('entryHint')}\n${entryText}`,
              }, entryText),
              h('button', {
                className: 'dsd-btn dsd-btn-sm', type: 'button',
                onClick: () => {
                  const write = globalThis.navigator?.clipboard?.writeText
                  if (typeof write === 'function') {
                    void write.call(globalThis.navigator.clipboard, entryText).catch(() => {})
                  }
                  setCopied(true)
                  clearTimeout(copyTimer.current)
                  copyTimer.current = setTimeout(() => setCopied(false), 2000)
                },
              }, copied ? t('copied') : t('copy')))),
        statusRow(t('guestLabel'), status.guest?.active
          ? h('a', {
              className: 'dsd-mono dsd-clip',
              href: guestHref,
              target: '_blank',
              rel: 'noreferrer',
              title: t('guestHint'),
            }, guestText)
          : '—'),
        statusRow(t('installedLabel'), installed
          ? clipped(install.dir)
          : Chip(partial ? t('installedPartial') : t('installedNo'), partial ? 'warn' : 'idle')),
        statusRow(t('idleLabel'), isService
          ? h('span', null,
              Chip(idle.autoExit ? t('idleEnabled') : t('idleDisabled'), idle.autoExit ? 'ok' : 'idle'),
              !idle.hasClient && !idle.busy ? h('span', { className: 'dsd-mono' }, ` ${format(idle.exitIn)}s`) : null)
          : h('span', { className: 'dsd-hint' }, t('idleNotService'))),
        statusRow(t('channelLabel'), (() => {
          const state = status.process?.channel
          if (state === 'own-route') return Chip(t('channelReady'), 'ok')
          if (state === 'failed') return Chip(t('channelFailed'), 'bad', status.entry?.file)
          return Chip(t('channelWaiting'), 'warn')
        })()),
        statusRow(t('loadLabel'), h('span', null,
          Chip(idle.hasClient ? t('loadClientOn') : t('loadClientOff'), idle.hasClient ? 'ok' : 'idle'),
          ' ',
          Chip(idle.busy ? t('loadWorkOn') : t('loadWorkOff'), idle.busy ? 'warn' : 'idle'))),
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
          h('div', { className: 'dsd-field dsd-fieldFull', key: 'listen' },
            h('span', { className: 'dsd-fieldLabel', id: 'dsd-listen-label' }, t('listenLabel')),
            h('div', {
              className: 'dsd-listen', role: 'group',
              'aria-labelledby': 'dsd-listen-label', 'aria-describedby': 'dsd-listen-hint',
            },
              draft.listen.map((entry, index) => h('div', { className: 'dsd-listen-row', key: `listen-${index}` },
                h('input', {
                  className: 'dsd-input', type: 'text', value: entry, spellCheck: false, disabled: running,
                  'aria-label': `${t('listenLabel')} ${index + 1}`,
                  'aria-invalid': errors.listen ? 'true' : 'false',
                  onChange: event => setListen(index, event.target.value),
                }),
                h('button', {
                  className: 'dsd-btn', type: 'button',
                  disabled: running || draft.listen.length <= 1,
                  title: t('listenRemove'), 'aria-label': `${t('listenRemove')} ${index + 1}`,
                  onClick: () => removeListen(index),
                }, '✕'))),
              h('button', {
                className: 'dsd-btn dsd-listen-add', type: 'button', disabled: running,
                onClick: addListen,
              }, `+ ${t('listenAdd')}`)),
            errors.listen ? h('span', { className: 'dsd-error', role: 'alert' }, errors.listen) : null,
            h('span', { className: 'dsd-hint', id: 'dsd-listen-hint' }, t('listenHint'))),
          field('scope', t('scopeLabel'), (id, hintId) => h('select', {
            className: 'dsd-input', id, value: draft.scope, disabled: running,
            'aria-describedby': hintId,
            onChange: event => edit({ scope: event.target.value }),
          },
            h('option', { value: 'system' }, t('scopeSystem')),
            h('option', { value: 'user' }, t('scopeUser'))),
            draft.scope === 'user' ? t('scopeUserHint') : t('scopeSystemHint')),
          field('internalPort', t('internalPortLabel'), (id, hintId, errorId) => h('input', {
            className: 'dsd-input', id, type: 'number', min: 1, max: 65535, value: draft.internalPort,
            disabled: running,
            'aria-describedby': errors.internalPort ? `${hintId} ${errorId}` : hintId,
            'aria-invalid': errors.internalPort ? 'true' : 'false',
            onChange: event => edit({ internalPort: event.target.value }),
          }), t('internalPortHint'), { error: errors.internalPort }),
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
          }), t('workdirHint'), { error: errors.workdir }),
          field('trusted', t('trustedLabel'), (id, hintId) => h('textarea', {
            className: 'dsd-textarea', id, value: draft.trustedHosts, spellCheck: false, rows: 3, disabled: running,
            'aria-describedby': hintId,
            onChange: event => edit({ trustedHosts: event.target.value }),
          }), t('trustedHint'), { full: true })),
        h('div', { className: 'dsd-switchRow' },
          h('div', { className: 'dsd-switchLine' },
            h('button', {
              type: 'button', role: 'switch', className: 'dsd-switch',
              'aria-checked': draft.autoExit ? 'true' : 'false',
              'aria-label': t('autoExitLabel'),
              'aria-describedby': 'dsd-autoexit-hint',
              'data-on': draft.autoExit ? 'true' : 'false',
              disabled: running,
              onClick: () => edit({ autoExit: !draft.autoExit }),
            }, h('span', { className: 'dsd-knob' })),
            h('span', { className: 'dsd-fieldLabel' }, t('autoExitLabel'))),
          h('span', { className: 'dsd-hint dsd-switchHint', id: 'dsd-autoexit-hint' }, t('autoExitHint'))),
        h('div', { className: 'dsd-switchRow' },
          h('div', { className: 'dsd-switchLine' },
            h('button', {
              type: 'button', role: 'switch', className: 'dsd-switch',
              'aria-checked': draft.guest ? 'true' : 'false',
              'aria-label': t('guestLabel'),
              'aria-describedby': 'dsd-guest-hint',
              'data-on': draft.guest ? 'true' : 'false',
              disabled: running,
              onClick: () => edit({ guest: !draft.guest }),
            }, h('span', { className: 'dsd-knob' })),
            h('span', { className: 'dsd-fieldLabel' }, t('guestLabel'))),
          h('span', { className: 'dsd-hint dsd-switchHint', id: 'dsd-guest-hint' }, t('guestHint'))),
        h('div', { className: 'dsd-actions' },
          h('button', {
            className: 'dsd-btn', type: 'button', disabled: running || !dirty || invalid || !supported,
            onClick: () => { void perform('save-options', payload(), 'save', t('saved')) },
          }, state.busy === 'save' ? t('saving') : t('save')),
          h('button', {
            className: 'dsd-btn', type: 'button', 'data-tone': 'primary',
            disabled: running || invalid || !supported,
            onClick: () => { void perform('install', payload(), 'install', t('installed')) },
          }, state.busy === 'install' ? t('installing') : t('install')),
          installed
            ? h('button', {
                className: 'dsd-btn dsd-btn-sm', type: 'button', 'data-tone': 'danger',
                disabled: running || !supported,
                ...(isService ? { title: t('selfWarning') } : {}),
                onClick: () => {
                  if (armed !== 'uninstall') {
                    setArmed('uninstall')
                    return
                  }
                  void perform('uninstall', { scope: draft.scope }, 'uninstall', t('uninstalled'), isService)
                },
              }, state.busy === 'uninstall'
                ? t('uninstalling')
                : armed === 'uninstall' ? t('confirmUninstall') : t('uninstall'))
            : null),
        installed
          ? h('p', { className: 'dsd-hint', role: 'status' }, status.pending ? t('pendingHint') : t('reloadHint'))
          : null,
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
        h('p', { className: 'dsd-groupLabel' }, `${t('socketGroup')} · ${stateLabel(t, socket.activeState)}`),
        h('div', { className: 'dsd-actions' },
          controlButton('socket', 'start', t('start')),
          controlButton('socket', 'stop', t('stop')),
          controlButton('socket', 'restart', t('restart')),
          controlButton('socket', 'enable', t('enable')),
          controlButton('socket', 'disable', t('disable'))),
        h('p', { className: 'dsd-groupLabel' }, `${t('serviceGroup')} · ${stateLabel(t, service.activeState)}`),
        h('div', { className: 'dsd-actions' },
          controlButton('service', 'start', t('start')),
          controlButton('service', 'stop', t('stop')),
          controlButton('service', 'restart', t('restart'))),
      ))

      // ---- installed files ----------------------------------------------
      if (Array.isArray(install.files) && install.files.length > 0) {
        cards.push(h('section', { className: 'dsd-card', key: 'files' },
          h('h3', { className: 'dsd-cardTitle' }, t('filesTitle')),
          h('ul', { className: 'dsd-files' }, install.files.map(file =>
            h('li', { key: file.path },
              h('span', null, `${file.exists ? '✓' : '✗'} ${t(`role${file.role[0].toUpperCase()}${file.role.slice(1)}`)}: `),
              h('span', { className: 'dsd-mono' }, file.path))))))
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
