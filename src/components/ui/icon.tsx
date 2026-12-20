import {
  Archive,
  ArrowRight,
  Ban,
  Bell,
  Calendar,
  ChartColumn,
  ChartGantt,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  Funnel,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  Inbox,
  Kanban,
  Key,
  LayoutGrid,
  List,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareCheck,
  Tag,
  Trash,
  TriangleAlert,
  Users,
  WifiOff,
  X,
  Zap,
  type LucideProps,
} from 'lucide-react-native';
import type { ComponentType } from 'react';
import Svg, { Path } from 'react-native-svg';

import { useDevFlowTheme } from '@/theme/theme-provider';

/** Complete 52-icon inventory in exact Figma `_Library / Icons` (`16:1114`) order. */
export const ICON_NAMES = [
  'Inbox',
  'Bell',
  'Kanban',
  'List',
  'Timeline',
  'Calendar',
  'CheckSquare',
  'LayoutGrid',
  'Search',
  'Filter',
  'Plus',
  'X',
  'Check',
  'ChevronDown',
  'ChevronRight',
  'ChevronLeft',
  'ArrowRight',
  'MoreHorizontal',
  'Sparkles',
  'GitBranch',
  'GitCommit',
  'GitPullRequest',
  'GitMerge',
  'GitHub',
  'AlertTriangle',
  'CheckCircle',
  'AlertCircle',
  'Ban',
  'Clock',
  'Tag',
  'Paperclip',
  'MessageSquare',
  'Send',
  'Eye',
  'EyeOff',
  'Lock',
  'ShieldCheck',
  'Key',
  'Settings',
  'BarChart',
  'Zap',
  'Users',
  'WifiOff',
  'Refresh',
  'Trash',
  'Archive',
  'Copy',
  'Download',
  'ExternalLink',
  'ScanFace',
  'Moon',
  'RotateCcw',
  'Mail',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

interface CustomVectorIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  accessibilityLabel?: string;
  testID?: string;
}

/** Crisp 24x24 stroke-only GitHub octocat icon matching Lucide geometry (`lucide-react-native@1.92.0` removed brand icons). */
function GitHubOctocatIcon({
  size = 20,
  color = 'currentColor',
  strokeWidth = 1.85,
  accessibilityLabel,
  testID,
}: CustomVectorIconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      accessibilityLabel={accessibilityLabel}
      testID={testID}>
      <Path
        d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9 18c-4.51 2-5-2-7-2"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

type IconRenderer = ComponentType<LucideProps> | ComponentType<CustomVectorIconProps>;

export const ICON_COMPONENTS: Record<IconName, IconRenderer> = {
  Inbox,
  Bell,
  Kanban,
  List,
  Timeline: ChartGantt,
  Calendar,
  CheckSquare: SquareCheck,
  LayoutGrid,
  Search,
  Filter: Funnel,
  Plus,
  X,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  MoreHorizontal: Ellipsis,
  Sparkles,
  GitBranch,
  GitCommit: GitCommitHorizontal,
  GitPullRequest,
  GitMerge,
  GitHub: GitHubOctocatIcon,
  AlertTriangle: TriangleAlert,
  CheckCircle: CircleCheck,
  AlertCircle: CircleAlert,
  Ban,
  Clock,
  Tag,
  Paperclip,
  MessageSquare,
  Send,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Key,
  Settings,
  BarChart: ChartColumn,
  Zap,
  Users,
  WifiOff,
  Refresh: RefreshCw,
  Trash,
  Archive,
  Copy,
  Download,
  ExternalLink,
  ScanFace,
  Moon,
  RotateCcw,
  Mail,
};

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  accessibilityLabel?: string;
  testID?: string;
}

export function Icon({
  name,
  size = 20,
  color,
  strokeWidth = 1.85,
  accessibilityLabel,
  testID,
}: IconProps) {
  const { colors } = useDevFlowTheme();
  const IconComponent = ICON_COMPONENTS[name];
  const resolvedColor = color ?? colors.textPrimary;

  return (
    <IconComponent
      size={size}
      color={resolvedColor}
      strokeWidth={strokeWidth}
      accessibilityLabel={accessibilityLabel}
      testID={testID ?? `icon-${name}`}
    />
  );
}
