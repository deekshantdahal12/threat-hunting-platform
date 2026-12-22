export const RANGES = [
  { value: '1', label: 'Last hour' },
  { value: '6', label: 'Last 6 hours' },
  { value: '24', label: 'Last 24 hours' },
  { value: '168', label: 'Last 7 days' },
];

export const GROUP_FIELDS = [
  { value: 'process', label: 'Program', fields: ['process'] },
  { value: 'parent_child', label: 'Parent and program', fields: ['parent', 'process'] },
  { value: 'command_line', label: 'Command line', fields: ['cmd'] },
  { value: 'user', label: 'User', fields: ['user'] },
  { value: 'dst_ip', label: 'Destination address', fields: ['ip'] },
  { value: 'dst_port', label: 'Destination port', fields: ['port'] },
];

export const SYNTAX = [
  { insert: 'process:', example: 'process:powershell.exe', text: 'Program name' },
  { insert: 'parent:', example: 'parent:winword.exe', text: 'Program that started it' },
  { insert: 'cmd:', example: 'cmd:"net user"', text: 'Words in the command line' },
  { insert: 'user:', example: 'user:admin', text: 'User account' },
  { insert: 'ip:', example: 'ip:192.168.1.*', text: 'Source or destination address' },
  { insert: 'port:', example: 'port:4444,1337', text: 'Destination port, any of these' },
  { insert: 'event:', example: 'event:4625', text: 'Windows event ID' },
  { insert: 'severity:', example: 'severity:critical', text: 'Severity of the alert it raised' },
  { insert: '!process:', example: '!process:chrome.exe', text: 'Put ! first to leave something out' },
];

export const EVENT_NAMES = {
  1: 'Program started',
  3: 'Network connection',
  1102: 'Security log cleared',
  1116: 'Defender detection',
  4104: 'PowerShell script',
  4624: 'Sign-in',
  4625: 'Failed sign-in',
  4688: 'Program started',
  5001: 'Defender turned off',
  6416: 'Device connected',
  7045: 'Service installed',
};

// Each hunt starts from a question. "look" tells the analyst how to judge the results.
export const HUNTS = [
  {
    id: 'rare-programs', title: 'Rare programs', mitre: 'T1204',
    question: 'Did a program run that almost never runs here?',
    query: 'event:1,4688', view: 'groups', by: 'process',
    look: 'Start with programs seen once. Check the folder: names that imitate Windows but run outside C:\\Windows\\System32 deserve a closer look.',
  },
  {
    id: 'odd-parents', title: 'Unusual parent programs', mitre: 'T1059',
    question: 'Did a program start something it normally would not?',
    query: 'event:1,4688', view: 'groups', by: 'parent_child',
    look: 'Office, a PDF reader or a browser starting cmd.exe or powershell.exe is a classic sign of a malicious document.',
  },
  {
    id: 'user-folders', title: 'Programs in download and temp folders', mitre: 'T1204.002',
    question: 'Did something run from a folder any user can write to?',
    query: 'event:1,4688 process:\\Temp\\,\\Downloads\\,\\Users\\Public\\', view: 'events',
    look: 'Installers and developer tools do this too. Ask whether you downloaded the file, and what it did next.',
  },
  {
    id: 'powershell', title: 'PowerShell that downloads or hides', mitre: 'T1059.001',
    question: 'Did a script fetch code or hide what it does?',
    query: 'cmd:DownloadString,DownloadFile,Invoke-WebRequest,Invoke-Expression,FromBase64String,-EncodedCommand', view: 'events',
    look: 'Read the script and find the address it contacts. Setup scripts use the same commands, so the address matters most.',
  },
  {
    id: 'built-in-tools', title: 'Windows tools used by attackers', mitre: 'T1218',
    question: 'Was a trusted Windows tool used to run or fetch something?',
    query: 'process:certutil.exe,mshta.exe,rundll32.exe,regsvr32.exe,bitsadmin.exe,wmic.exe', view: 'events',
    look: 'rundll32.exe is common and usually fine. Look for web addresses or files outside the Windows folder in the command line.',
  },
  {
    id: 'discovery', title: 'Looking around the computer', mitre: 'T1087',
    question: 'Is someone listing users, settings or the network?',
    query: 'process:whoami.exe,net.exe,net1.exe,ipconfig.exe,systeminfo.exe,nltest.exe,quser.exe', view: 'events',
    look: 'One command is normal. Several within a few minutes, from the same parent program, look like an intruder getting oriented.',
  },
  {
    id: 'persistence', title: 'Set to start again later', mitre: 'T1053.005',
    question: 'Did something arrange to run after a restart?',
    query: 'cmd:schtasks,\\CurrentVersion\\Run,New-ScheduledTask,New-Service', view: 'events',
    look: 'Find which program is scheduled and where its file is stored. Updaters are the usual harmless match.',
  },
  {
    id: 'rare-addresses', title: 'Rare internet addresses', mitre: 'T1071',
    question: 'Did a program contact an address nothing else uses?',
    query: 'event:3', view: 'groups', by: 'dst_ip',
    look: 'Many single addresses are normal because of web browsing. Filter on one and check which program made the connection.',
  },
  {
    id: 'odd-ports', title: 'Connections on unusual ports', mitre: 'T1571',
    question: 'Is something talking outside normal web traffic?',
    query: 'event:3 !port:80,443', view: 'events',
    look: 'Mail, games and chat use other ports. A script tool or an unknown program doing it is worth checking.',
  },
  {
    id: 'failed-signins', title: 'Failed sign-ins', mitre: 'T1110',
    question: 'Is someone guessing a password?',
    query: 'event:4625', view: 'events',
    look: 'Needs administrator rights to collect. Look for many failures in a short time, then a successful sign-in (event:4624).',
  },
  {
    id: 'new-services', title: 'New Windows services', mitre: 'T1543.003',
    question: 'Was a background service installed?',
    query: 'event:7045', view: 'events',
    look: 'Match each service to software you installed. Services that run cmd.exe or a file in a temp folder are suspicious.',
  },
  {
    id: 'cover-tracks', title: 'Protection off or logs cleared', mitre: 'T1562.001',
    question: 'Did someone try to hide?',
    query: 'event:5001,1102', view: 'events',
    look: 'Either event should have a person and a reason behind it. If nobody did it on purpose, treat it as serious.',
  },
];
