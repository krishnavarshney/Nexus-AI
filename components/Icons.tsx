import React from 'react';
export {
  LayoutGrid as CanvasIcon,
  MessageSquare as ChatIcon,
  FileUp as FileUpIcon,
  Settings as SettingsIcon,
  User as UserIcon,
  Pencil as PencilIcon,
  Trash2 as TrashIcon,
  Check as CheckIcon,
  X as XIcon,
  LayoutDashboard as WorkspaceIcon,
  Search as SearchIcon,
  Sparkles as SparklesIcon,
  Copy as CopyIcon,
  RefreshCw as RefreshCwIcon,
  Send as SendIcon,
  Square as StopIcon,
  Plus as PlusIcon,
  Mic as MicIcon,
  Sun as SunIcon,
  Moon as MoonIcon,
  Laptop as LaptopIcon,
  Menu as MenuIcon,
  ChevronDown,
  ArrowUp as ArrowUpIcon,
  ThumbsUp as ThumbsUpIcon,
  ThumbsDown as ThumbsDownIcon,
  Info as InfoIcon,
  CheckCircle2,
  XCircle,
  ArrowDown as ArrowDownIcon,
  Command as CommandIcon,
  Link as LinkIcon,
  KeyRound as KeyRoundIcon,
  Scan as ScanIcon,
  ChevronRight as ChevronRightIcon,
  ChevronLeft as ChevronLeftIcon,
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
  LocateFixed as LocateFixedIcon,
  LogOut as LogOutIcon,
  MousePointer2 as MousePointer2Icon,
  Pin as PinIcon,
  Archive as ArchiveIcon,
  FilePenLine as EditIcon,
  MessageSquare as MessageSquareIcon,
  MoreHorizontal,
  Loader2 as SpinnerIcon,
  File as FileIcon,
  Palette as PaletteIcon,
  MessageCircle as MessageCircleIcon,
  PlugZap as PlugZapIcon,
  Database as DatabaseIcon,
  Upload as UploadIcon,
  Download as DownloadIcon,
  SlidersHorizontal as TuneIcon,
  Server as ServerIcon,
  Smile as SmileIcon,
  Folder as FolderIcon,
  FolderOpen as FolderOpenIcon,
  FolderPlus as FolderPlusIcon,
  FolderSymlink as MoveToFolderIcon,
  PenSquare as PenSquareIcon,
  BarChart3 as BarChart3Icon,
  Lightbulb as LightbulbIcon,
  Code as CodeIcon,
  Circle,
  GitBranch,
  Eye as EyeIcon,
  GalleryVerticalEnd as AddToCanvasIcon,
  Type as TextIcon,
  Heading1 as Heading1Icon,
  Heading2 as Heading2Icon,
  Heading3 as Heading3Icon,
  CheckSquare as CheckSquareIcon,
  FileText as FileTextIcon,
  Crosshair as CrosshairIcon,
  Wrench as WrenchIcon,
  Bold as BoldIcon,
  Italic as ItalicIcon,
  CaseSensitive as CaseSensitiveIcon,
  FileCode as FileCodeIcon,
  FileImage as FileImageIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip as PaperclipIcon,
  ArrowUpRight,
  Braces as BracesIcon,
  ScanText as ScanTextIcon,
  Briefcase as BriefcaseIcon,
  Zap as ZapIcon,
  GripVertical,
  Wand2,
  BookText,
  Pilcrow,
  Shrink,
  Bot as BotIcon,
  BrainCircuit as BrainCircuitIcon,
  Terminal as TerminalIcon,
  Play as PlayIcon,
  Crosshair as FocusIcon,
  GitFork as GitForkIcon,
  Github as GithubIcon,
  Github as GitHubIcon,
  ListFilter as FilterIcon,
  AlertTriangle as AlertTriangleIcon,
  Sigma,
  Atom,
  Clapperboard,
  TestTube2,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Activity as ActivityIcon,
  Target as TargetIcon,
  ArrowRight as ArrowRightIcon,
  Feather as FeatherIcon,
  Drama as DramaIcon,
  MessageSquarePlus as MessageSquarePlusIcon,
} from 'lucide-react';

export const NexusAILogo: React.FC<React.SVGProps<SVGSVGElement>> = (props) => {
    const styles = `
    .core {
      animation: pulse 2.5s infinite ease-in-out;
      transform-origin: 50% 50%;
    }
    @keyframes pulse {
      0%, 100% { r: 8; opacity: 1; }
      50% { r: 11; opacity: 0.7; }
    }
    .spark { animation: sparkle 3s infinite; }
    @keyframes sparkle {
      0%, 80%, 100% { opacity: 0.2; r: 1.5; }
      40% { opacity: 1; r: 3.5; }
    }
    .s1 { animation-delay: 0s; }
    .s2 { animation-delay: 0.8s; }
    .s3 { animation-delay: 1.6s; }
    .s4 { animation-delay: 2.2s; }
    .wave {
      fill: none;
      stroke: url(#nexusWave);
      stroke-width: 2;
      stroke-linecap: round;
      opacity: 0.9;
      transform-origin: 50% 50%;
    }
    .w1 { animation: spin 8s linear infinite; }
    .w2 { animation: spin 12s linear infinite reverse; }
    .w3 { animation: spin 20s linear infinite; opacity: 0.6; }
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    `;

    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-labelledby="title desc" {...props}>
        <title id="title">Nexus AI Fluid Wave Logo</title>
        <desc id="desc">Animated AI logo with pulsing core, glowing sparkles, and rotating wave arcs.</desc>
        <defs>
          <linearGradient id="nexusWave" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06B6D4"/>
            <stop offset="40%" stopColor="#6366F1"/>
            <stop offset="80%" stopColor="#8B5CF6"/>
            <stop offset="100%" stopColor="#EC4899"/>
          </linearGradient>
        </defs>
        <style dangerouslySetInnerHTML={{ __html: styles }} />
        <circle className="core" cx="50" cy="50" r="8" fill="url(#nexusWave)"/>
        <path className="wave w1" d="M30,50c10-20 30-20 40,0c-10,20 -30,20 -40,0z"/>
        <path className="wave w2" d="M25,50c12-28 38-28 50,0c-12,28 -38,28 -50,0z"/>
        <path className="wave w3" d="M20,50c15-35 45-35 60,0c-15,35 -45,35 -60,0z"/>
        <circle className="spark s1" cx="65" cy="28" r="2" fill="white"/>
        <circle className="spark s2" cx="34" cy="30" r="2" fill="white"/>
        <circle className="spark s3" cx="70" cy="60" r="2" fill="white"/>
        <circle className="spark s4" cx="40" cy="72" r="2" fill="white"/>
      </svg>
    );
};

export const GoogleIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Google" {...props}>
        <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
        />
        <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
        />
        <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            fill="#FBBC05"
        />
        <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
        />
    </svg>
);

export const GeminiIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => {
    const uid = React.useId().replace(/:/g, '');
    const gradId = `gemini-sparkle-${uid}`;
    return (
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Gemini" {...props}>
            <defs>
                <linearGradient id={gradId} x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1A73E8" />
                    <stop offset="38%" stopColor="#4285F4" />
                    <stop offset="72%" stopColor="#8E6CEF" />
                    <stop offset="100%" stopColor="#D96570" />
                </linearGradient>
            </defs>
            <path
                d="M12 1C12 7.1 16.9 12 23 12C16.9 12 12 16.9 12 23C12 16.9 7.1 12 1 12C7.1 12 12 7.1 12 1Z"
                fill={`url(#${gradId})`}
            />
        </svg>
    );
};

export const OpenAIIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg viewBox="0 0 24 24" role="img" xmlns="http://www.w3.org/2000/svg" {...props}>
      <title>OpenAI icon</title>
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" fill="currentColor" />
    </svg>
);

export const AnthropicIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" shapeRendering="geometricPrecision" textRendering="geometricPrecision" imageRendering="optimizeQuality" fillRule="evenodd" clipRule="evenodd" viewBox="0 0 512 509.64" {...props}><path fill="#D77655" d="M115.612 0h280.775C459.974 0 512 52.026 512 115.612v278.415c0 63.587-52.026 115.612-115.613 115.612H115.612C52.026 509.639 0 457.614 0 394.027V115.612C0 52.026 52.026 0 115.612 0z"/><path fill="#FCF2EE" fillRule="nonzero" d="M142.27 316.619l73.655-41.326 1.238-3.589-1.238-1.996-3.589-.001-12.31-.759-42.084-1.138-36.498-1.516-35.361-1.896-8.897-1.895-8.34-10.995.859-5.484 7.482-5.03 10.717.935 23.683 1.617 35.537 2.452 25.782 1.517 38.193 3.968h6.064l.86-2.451-2.073-1.517-1.618-1.517-36.776-24.922-39.81-26.338-20.852-15.166-11.273-7.683-5.687-7.204-2.451-15.721 10.237-11.273 13.75.935 3.513.936 13.928 10.716 29.749 23.027 38.848 28.612 5.687 4.727 2.275-1.617.278-1.138-2.553-4.271-21.13-38.193-22.546-38.848-10.035-16.101-2.654-9.655c-.935-3.968-1.617-7.304-1.617-11.374l11.652-15.823 6.445-2.073 15.545 2.073 6.547 5.687 9.655 22.092 15.646 34.78 24.265 47.291 7.103 14.028 3.791 12.992 1.416 3.968 2.449-.001v-2.275l1.997-26.641 3.69-32.707 3.589-42.084 1.239-11.854 5.863-14.206 11.652-7.683 9.099 4.348 7.482 10.716-1.036 6.926-4.449 28.915-8.72 45.294-5.687 30.331h3.313l3.792-3.791 15.342-20.372 25.782-32.227 11.374-12.789 13.27-14.129 8.517-6.724 16.1-.001 11.854 17.617-5.307 18.199-16.581 21.029-13.75 17.819-19.716 26.54-12.309 21.231 1.138 1.694 2.932-.278 44.536-9.479 24.062-4.347 28.714-4.928 12.992 6.066 1.416 6.167-5.106 12.613-30.71 7.583-36.018 7.204-53.636 12.689-.657.48.758.935 24.164 2.275 10.337.556h25.301l47.114 3.514 12.309 8.139 7.381 9.959-1.238 7.583-18.957 9.655-25.579-6.066-59.702-14.205-20.474-5.106-2.83-.001v1.694l17.061 16.682 31.266 28.233 39.152 36.397 1.997 8.999-5.03 7.102-5.307-.758-34.401-25.883-13.27-11.651-30.053-25.302-1.996-.001v2.654l6.926 10.136 36.574 54.975 1.895 16.859-2.653 5.485-9.479 3.311-10.414-1.895-21.408-30.054-22.092-33.844-17.819-30.331-2.173 1.238-10.515 113.261-4.929 5.788-11.374 4.348-9.478-7.204-5.03-11.652 5.03-23.027 6.066-30.052 4.928-23.886 4.449-29.674 2.654-9.858-.177-.657-2.173.278-22.37 30.71-34.021 45.977-26.919 28.815-6.445 2.553-11.173-5.789 1.037-10.337 6.243-9.2 37.257-47.392 22.47-29.371 14.508-16.961-.101-2.451h-.859l-98.954 64.251-17.618 2.275-7.583-7.103.936-11.652 3.589-3.791 29.749-20.474-.101.102.024.101z"/></svg>
);

export const MetaIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg id="Layer_1" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink" viewBox="0 0 287.56 191" {...props}>
        <defs>
            <style dangerouslySetInnerHTML={{__html: `.cls-1{fill:#0081fb;}.cls-2{fill:url(#linear-gradient);}.cls-3{fill:url(#linear-gradient-2);}`}} />
            <linearGradient id="linear-gradient" x1="62.34" y1="101.45" x2="260.34" y2="91.45" gradientTransform="matrix(1, 0, 0, -1, 0, 192)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#0064e1"/><stop offset="0.4" stopColor="#0064e1"/><stop offset="0.83" stopColor="#0073ee"/><stop offset="1" stopColor="#0082fb"/></linearGradient>
            <linearGradient id="linear-gradient-2" x1="41.42" y1="53" x2="41.42" y2="126" gradientTransform="matrix(1, 0, 0, -1, 0, 192)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#0082fb"/><stop offset="1" stopColor="#0064e0"/></linearGradient>
        </defs>
        <title>facebook-meta</title>
        <path className="cls-1" d="M31.06,126c0,11,2.41,19.41,5.56,24.51A19,19,0,0,0,53.19,160c8.1,0,15.51-2,29.79-21.76,11.44-15.83,24.92-38,34-52l15.36-23.6c10.67-16.39,23-34.61,37.18-47C181.07,5.6,193.54,0,206.09,0c21.07,0,41.14,12.21,56.5,35.11,16.81,25.08,25,56.67,25,89.27,0,19.38-3.82,33.62-10.32,44.87C271,180.13,258.72,191,238.13,191V160c17.63,0,22-16.2,22-34.74,0-26.42-6.16-55.74-19.73-76.69-9.63-14.86-22.11-23.94-35.84-23.94-14.85,0-26.8,11.2-40.23,31.17-7.14,10.61-14.47,23.54-22.7,38.13l-9.06,16c-18.2,32.27-22.81,39.62-31.91,51.75C84.74,183,71.12,191,53.19,191c-21.27,0-34.72-9.21-43-23.09C3.34,156.6,0,141.76,0,124.85Z"/>
        <path className="cls-2" d="M24.49,37.3C38.73,15.35,59.28,0,82.85,0c13.65,0,27.22,4,41.39,15.61,15.5,12.65,32,33.48,52.63,67.81l7.39,12.32c17.84,29.72,28,45,33.93,52.22,7.64,9.26,13,12,19.94,12,17.63,0,22-16.2,22-34.74l27.4-.86c0,19.38-3.82,33.62-10.32,44.87C271,180.13,258.72,191,238.13,191c-12.8,0-24.14-2.78-36.68-14.61-9.64-9.08-20.91-25.21-29.58-39.71L146.08,93.6c-12.94-21.62-24.81-37.74-31.68-45C107,40.71,97.51,31.23,82.35,31.23c-12.27,0-22.69,8.61-31.41,21.78Z"/>
        <path className="cls-3" d="M82.35,31.23c-12.27,0-22.69,8.61-31.41,21.78C38.61,71.62,31.06,99.34,31.06,126c0,11,2.41,19.41,5.56,24.51L10.14,167.91C3.34,156.6,0,141.76,0,124.85,0,94.1,8.44,62.05,24.49,37.3,38.73,15.35,59.28,0,82.85,0Z"/>
    </svg>
);

export const MistralIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" fillRule="evenodd" clipRule="evenodd" strokeLinejoin="round" strokeMiterlimit="2" {...props}>
        <g transform="translate(6 79.299) scale(1.96335)">
            <clipPath id="prefix__a"><path d="M0 0h254.667v180H0z"/></clipPath>
            <g clipPath="url(#prefix__a)">
                <g transform="scale(1.33333)">
                    <clipPath id="prefix__b"><path d="M0 0h190.141v135H0z"/></clipPath>
                    <g clipPath="url(#prefix__b)" fillRule="nonzero">
                        <path fill="#ffd800" d="M27.153 0h27.169v27.089H27.153zM135.815 0h27.169v27.089h-27.169z"/><path fill="#ffaf00" d="M27.153 27.091h54.329V54.18H27.153zM108.661 27.091h54.329V54.18h-54.329z"/><path fill="#ff8205" d="M27.153 54.168h135.819v27.089H27.153z"/><path fill="#fa500f" d="M27.153 81.259h27.169v27.09H27.153zM81.492 81.259h27.169v27.09H81.492zM135.815 81.259h27.169v27.09h-27.169z"/><path fill="#e10500" d="M-.001 108.339h81.489v27.09H-.001zM108.661 108.339h81.498v27.09h-81.498z"/>
                    </g>
                </g>
            </g>
        </g>
    </svg>
);

export const OllamaIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg fill="none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" {...props}>
        <path fillRule="evenodd" clipRule="evenodd" d="M168.64 23.253c4.608 1.814 8.768 4.8 12.544 8.747 6.293 6.528 11.605 15.872 15.659 26.944 4.074 11.136 6.72 23.467 7.722 35.84a107.824 107.824 0 0143.712-13.568l1.088-.085c18.56-1.494 36.907 1.856 52.907 10.112a103.091 103.091 0 016.336 3.626c1.067-12.138 3.669-24.192 7.68-35.072 4.053-11.093 9.365-20.416 15.637-26.965a35.628 35.628 0 0112.566-8.747c5.482-2.133 11.306-2.517 16.981-.896 8.555 2.432 15.893 7.851 21.675 15.723 5.29 7.19 9.258 16.405 11.968 27.456 4.906 19.925 5.76 46.144 2.453 77.76l1.131.853.554.406c16.15 12.288 27.392 29.802 33.344 50.133 9.28 31.723 4.608 67.307-11.392 87.211l-.384.448.043.064c8.896 16.256 14.293 33.429 15.445 51.2l.043.64c1.365 22.72-4.267 45.589-17.365 68.053l-.15.213.214.512c10.069 24.683 13.226 49.536 9.344 74.368l-.128.832a13.888 13.888 0 01-15.936 11.435 13.83 13.83 0 01-11.31-10.43 13.828 13.828 0 01-.21-5.399c3.562-22.038.213-44.139-10.24-66.624a13.713 13.713 0 01.853-13.163l.085-.128c12.886-19.712 18.219-39.04 17.067-58.027-.981-16.618-6.933-32.938-17.067-48.49a13.737 13.737 0 013.84-18.902l.192-.128c5.184-3.392 9.963-12.053 12.374-23.893a90.218 90.218 0 00-2.027-42.112c-4.373-14.933-12.373-27.392-23.573-35.904-12.694-9.685-29.504-14.357-50.774-13.013a13.93 13.93 0 01-13.482-7.915c-6.699-14.187-16.47-24.341-28.651-30.635a70.145 70.145 0 00-37.803-7.082c-26.56 2.112-49.984 17.088-56.96 35.968a13.91 13.91 0 01-13.013 9.066c-22.763.043-40.384 5.376-53.269 14.998-11.136 8.32-18.731 19.946-22.742 33.877a86.824 86.824 0 00-1.45 40.235c2.389 11.904 7.061 21.76 12.416 27.072l.17.149c4.523 4.416 5.483 11.307 2.326 16.747-7.68 13.269-13.419 33.045-14.358 52.053-1.066 21.717 3.968 40.576 15.339 54.101l.341.406a13.711 13.711 0 012.027 14.72c-12.288 26.368-16.064 48.042-11.989 65.109a13.91 13.91 0 01-27.072 6.357c-5.184-21.717-1.664-46.592 10.09-74.624l.299-.746-.17-.256a92.574 92.574 0 01-12.758-27.926l-.107-.405a122.965 122.965 0 01-3.776-38.08c.939-19.413 5.931-39.296 13.27-55.253l.256-.555-.043-.043c-6.25-8.917-10.88-20.33-13.44-32.96l-.107-.512a114.176 114.176 0 011.984-53.12c5.59-19.52 16.576-36.288 32.768-48.405 1.28-.96 2.624-1.92 3.968-2.816-3.392-31.851-2.538-58.24 2.39-78.293 2.709-11.051 6.698-20.267 11.989-27.456 5.76-7.851 13.099-13.27 21.653-15.723 5.675-1.621 11.52-1.259 17.003.896v.021zm87.808 193.92c19.968 0 38.4 6.678 52.181 18.24 13.44 11.243 21.44 26.347 21.44 41.387 0 18.944-8.661 33.707-24.17 43.136-13.227 8-30.955 11.883-51.264 11.883-21.526 0-39.915-5.526-53.184-15.659-13.163-10.027-20.544-24.107-20.544-39.36 0-15.083 8.49-30.229 22.528-41.515 14.25-11.456 33.066-18.112 53.013-18.112zm0 19.115a65.498 65.498 0 00-40.875 13.867c-9.834 7.893-15.402 17.813-15.402 26.666 0 9.131 4.48 17.686 13.013 24.192 9.707 7.403 23.979 11.691 41.451 11.691 17.045 0 31.424-3.136 41.216-9.088 9.877-5.973 14.933-14.635 14.933-26.816 0-9.024-5.248-18.987-14.571-26.795-10.325-8.64-24.32-13.717-39.765-13.717zm14.123 25.813l.085.086a7.431 7.431 0 01-1.195 10.453l-6.229 4.907v9.514a7.999 7.999 0 01-8.021 7.958 8.004 8.004 0 01-8.022-7.958v-9.813l-5.781-4.651a7.4 7.4 0 01-1.109-10.453 7.53 7.53 0 0110.538-1.088l4.587 3.669 4.693-3.712a7.533 7.533 0 0110.454 1.088zm-107.52-40.938c10.197 0 18.496 8.32 18.496 18.581a18.564 18.564 0 01-18.518 18.581 18.559 18.559 0 01-18.496-18.56 18.565 18.565 0 015.399-13.129 18.609 18.609 0 0113.119-5.473zm185.728 0c10.24 0 18.517 8.32 18.517 18.581a18.559 18.559 0 01-18.517 18.581 18.56 18.56 0 01-18.496-18.56 18.56 18.56 0 0118.496-18.602zM158.72 49.067l-.064.042a14.06 14.06 0 00-6.08 5.078l-.107.128c-2.944 4.032-5.504 9.962-7.424 17.749-3.626 14.763-4.608 34.795-2.645 59.349 9.173-2.73 19.179-4.437 29.952-5.056l.213-.021.406-.725a69.41 69.41 0 013.157-5.099c2.624-16.448.469-36.096-5.397-52.139-2.859-7.765-6.336-13.866-9.664-17.344a13.403 13.403 0 00-2.283-1.92l-.064-.042zm195.712.853l-.043.021a13.396 13.396 0 00-2.282 1.92c-3.328 3.478-6.827 9.6-9.664 17.366-6.187 16.938-8.256 37.888-4.907 54.869l1.237 2.069.171.299h.64a110.599 110.599 0 0131.275 4.523c1.834-23.979.81-43.584-2.731-58.07-1.92-7.786-4.48-13.717-7.445-17.749l-.086-.128a14.054 14.054 0 00-6.08-5.099h-.085v-.021z" fill="currentColor"/></svg>
);

export const QwenIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="27.55 17.52 147.28 145.51" {...props}>
        <path d="M174.82 108.75L155.38 75L165.64 57.75C166.46 56.31 166.46 54.53 165.64 53.09L155.38 35.84C154.86 34.91 153.87 34.33 152.78 34.33H114.88L106.14 19.03C105.62 18.1 104.63 17.52 103.54 17.52H83.3C82.21 17.52 81.22 18.1 80.7 19.03L61.26 52.77H41.02C39.93 52.77 38.94 53.35 38.42 54.28L28.16 71.53C27.34 72.97 27.34 74.75 28.16 76.19L45.52 107.5L36.78 122.8C35.96 124.24 35.96 126.02 36.78 127.46L47.04 144.71C47.56 145.64 48.55 146.22 49.64 146.22H87.54L96.28 161.52C96.8 162.45 97.79 163.03 98.88 163.03H119.12C120.21 163.03 121.2 162.45 121.72 161.52L141.16 127.78H158.52C159.61 127.78 160.6 127.2 161.12 126.27L171.38 109.02C172.2 107.58 172.2 105.8 171.38 104.36L174.82 108.75Z" fill="url(#paint0_radial_qwen)"/>
        <path d="M119.12 163.03H98.88L87.54 144.71H49.64L61.26 126.39H80.7L38.42 55.29H61.26L83.3 19.03L93.56 37.35L83.3 55.29H161.58L151.32 72.54L170.76 106.28H151.32L141.16 88.34L101.18 163.03H119.12Z" fill="white"/>
        <path d="M127.86 79.83H76.14L101.18 122.11L127.86 79.83Z" fill="url(#paint1_radial_qwen)"/>
        <defs>
        <radialGradient id="paint0_radial_qwen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(100 100) rotate(90) scale(100)">
        <stop stopColor="#665CEE"/>
        <stop offset="1" stopColor="#332E91"/>
        </radialGradient>
        <radialGradient id="paint1_radial_qwen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(100 100) rotate(90) scale(100)">
        <stop stopColor="#665CEE"/>
        <stop offset="1" stopColor="#332E91"/>
        </radialGradient>
        </defs>
    </svg>
);

export const DeepseekIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg id="Layer_2" data-name="Layer 2" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 377.1 277.86" {...props}>
        <g id="Layer_1-2" data-name="Layer 1">
        <path id="path" fill="#4d6bfe" strokeWidth={0} d="M373.15,23.32c-4-1.95-5.72,1.77-8.06,3.66-.79.62-1.47,1.43-2.14,2.14-5.85,6.26-12.67,10.36-21.57,9.86-13.04-.71-24.16,3.38-33.99,13.37-2.09-12.31-9.04-19.66-19.6-24.38-5.54-2.45-11.13-4.9-14.99-10.23-2.71-3.78-3.44-8-4.81-12.16-.85-2.51-1.72-5.09-4.6-5.52-3.13-.5-4.36,2.14-5.58,4.34-4.93,8.99-6.82,18.92-6.65,28.97.43,22.58,9.97,40.56,28.89,53.37,2.16,1.46,2.71,2.95,2.03,5.09-1.29,4.4-2.82,8.68-4.19,13.09-.85,2.82-2.14,3.44-5.15,2.2-10.39-4.34-19.37-10.76-27.29-18.55-13.46-13.02-25.63-27.41-40.81-38.67-3.57-2.64-7.12-5.09-10.81-7.41-15.49-15.07,2.03-27.45,6.08-28.9,4.25-1.52,1.47-6.79-12.23-6.73-13.69.06-26.24,4.65-42.21,10.76-2.34.93-4.79,1.61-7.32,2.14-14.5-2.73-29.55-3.35-45.29-1.58-29.62,3.32-53.28,17.34-70.68,41.28C1.29,88.2-3.63,120.88,2.39,155c6.33,35.91,24.64,65.68,52.8,88.94,29.18,24.1,62.8,35.91,101.15,33.65,23.29-1.33,49.23-4.46,78.48-29.24,7.38,3.66,15.12,5.12,27.97,6.23,9.89.93,19.41-.5,26.79-2.02,11.55-2.45,10.75-13.15,6.58-15.13-33.87-15.78-26.44-9.36-33.2-14.54,17.21-20.41,43.15-41.59,53.3-110.19.79-5.46.11-8.87,0-13.3-.06-2.67.54-3.72,3.61-4.03,8.48-.96,16.72-3.29,24.28-7.47,21.94-12,30.78-31.69,32.87-55.33.31-3.6-.06-7.35-3.86-9.24ZM181.96,235.97c-32.83-25.83-48.74-34.33-55.31-33.96-6.14.34-5.04,7.38-3.69,11.97,1.41,4.53,3.26,7.66,5.85,11.63,1.78,2.64,3.01,6.57-1.78,9.49-10.57,6.58-28.95-2.2-29.82-2.64-21.38-12.59-39.26-29.24-51.87-52.01-12.16-21.92-19.23-45.43-20.39-70.52-.31-6.08,1.47-8.22,7.49-9.3,7.92-1.46,16.11-1.77,24.03-.62,33.49,4.9,62.01,19.91,85.9,43.63,13.65,13.55,23.97,29.71,34.61,45.49,11.3,16.78,2.4,36.5-12.2,49.63-1.63,1.47-3.8,3.32-3.32,5.65.62,3.11-1.6,4.62-4.08,4.71-7.86.28-15.78.34-23.64-.17-10.05-.65-19.97-2.09-29.67-4.46-1.92-.47-3.35-1.99-3.35-3.95,0-5.74,2.37-11.23,4.54-16.78,1.72-4.43,3.16-9.1,5.55-13.37.56-.99,1.15-2,1.81-2.92,4.03-5.74,1.84-9.3-5.27-10.64-15.93-3-31.29-3.66-47.11-1.4-11.52,1.66-22.95,4.6-33.87,8.81-8.22,3.17-16.28,6.85-23.97,11.51-11.2,6.85-21.49,14.93-29.21,25.66-10.15,14.15-15.84,30.31-16.49,47.46-.37,10.12,1.6,19.34,4.99,28.29.56,1.46.34,2.98-.31,4.34-3.52,6.85-1.95,12.03,3.38,15.69,7.69,5.27,16.28,6.85,25.07,7.1,19.91.56,38.25-3,55.5-11.57,21.05-10.42,39-25.54,52.31-45.71,11.77-17.89,20.08-37.4,24.03-58.54.56-2.95.82-6.11,3-7.77,6.85-5.18,9.75-2.29,12.72.68,13.21,13.15,22.28,29.3,31.75,44.9,2.82,4.68,5.82,9.24,9.63,12.96,4.65,4.53,10.29,7.55,16.52,9.04,11.36,2.7,22.42,3.95,33.56,4.03,2.43.03,4.74.06,7.09.06.45,0,.85-.09,1.27-.14,3.26-.47,3.61-2.54,2.37-4.9-1.55-2.98-3.92-5.33-5.71-8.11-8.54-13.21-14.7-27.48-18.78-42.84-.71-2.64-1.12-5.46-1.58-8.22-1.29-8.08.37-14.15,8.71-18.27,10.02-4.93,20.5-8.4,30.75-12.72,1.41-.59,2.82-1.15,4.25-1.74,2.82-1.18,5.18-3.41,4.74-6.88-.71-5.65-5.18-8.22-10.08-9.83-12.23-4-24.87-6.23-37.46-8.54-15.01-2.79-29.97-5.24-44.87-8.19-3.23-.62-4.14-2.23-3.66-5.49.88-5.8,5.43-9,10.45-11.45,10.67-5.18,21.84-8.05,33.14-10.23,10.05-1.95,20-3.52,29.82-5.33,14.65-2.67,29.3-5.27,43.98-7.74,13.04-2.2,26.08-4.43,39.12-6.32,1.15-.17,2.23.82,3.35,1.24Z"/>
        </g>
    </svg>
);

export const KimiIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" {...props}>
        <path d="M21.54,13.46A9.86,9.86,0,0,1,11.1,2.46a.75.75,0,0,0-1-.74,10,10,0,1,0,12.18,12.18.75.75,0,0,0-.74-1Z"/>
    </svg>
);

export const OpenRouterIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <path
            d="M3 12h4.2c1.4 0 2.6-.7 3.4-1.8l2-2.8c.8-1.1 2-1.8 3.4-1.8H20"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M17.5 3.3L20.4 5.6L17.5 7.9"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M3 12h4.2c1.4 0 2.6.7 3.4 1.8l2 2.8c.8 1.1 2 1.8 3.4 1.8H20"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <path
            d="M17.5 16.1L20.4 18.4L17.5 20.7"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

export const NvidiaIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <path
            fill="#76B900"
            d="M8.95 8.74V7.1c.14-.01.28-.02.42-.02 3.9-.12 6.46 3.35 6.46 3.35s-2.76 3.84-5.73 3.84c-.43 0-.81-.07-1.15-.19v-4.27c1.52.18 1.82.85 2.74 2.38l2.03-1.71s-1.48-1.94-3.99-1.94c-.27 0-.53.02-.78.06v.14zm0-4.38v1.83l.42-.03c5.43-.18 8.97 4.46 8.97 4.46s-4.07 4.94-8.3 4.94c-.39 0-.75-.04-1.09-.1v1.45c.29.04.6.06.91.06 3.95 0 6.81-2.02 9.57-4.4.46.37 2.33 1.26 2.71 1.65-2.62 2.19-8.73 3.96-12.19 3.96-.34 0-.67-.02-1-.06v1.96H23V4.36H8.95zm0 9.72v1.38c-3.64-.65-4.65-4.44-4.65-4.44s1.75-1.94 4.65-2.25v1.51h-.01c-1.52-.18-2.71 1.24-2.71 1.24s.67 2.4 2.72 2.56zM2.61 10.89s2.15-3.17 6.34-3.5V5.74C4.29 6.12 1 10.17 1 10.17s2.09 6.04 7.95 6.6v-1.36c-4.34-.55-6.34-4.52-6.34-4.52z"
        />
    </svg>
);