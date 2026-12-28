import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../store/slices/authSlice';
import { 
    LayoutDashboard, 
    Users, 
    CreditCard, 
    History, 
    Settings, 
    Banknote,
    PieChart,
    Package,
    Receipt,
    ShieldCheck,
    ShoppingCart,
    PlusCircle,
    Send,
    ArrowRightLeft,
    ChevronDown,
    DollarSign,
    Store,
    Lock,
    ArrowUpCircle,
    Briefcase,
    UserPlus,
    FileText,
    Landmark,
    Shield,
    GraduationCap,
    BookOpen,
    Info,
    Database,
    ClipboardList,
    Home,
    Printer
} from 'lucide-react';
import { useGetSidebarQuery } from '../store/securityApi';

const IconMap = {
    LayoutDashboard, Users, CreditCard, History, Settings,
    Banknote, PieChart, Package, Receipt, ShieldCheck, ShoppingCart,
    PlusCircle, Send, ArrowRightLeft, ChevronDown, DollarSign, Store, Lock,
    ArrowUpCircle, Briefcase, UserPlus, FileText, Landmark, Shield,
    GraduationCap, BookOpen, Info, Database, ClipboardList, Home, Printer
};

const Sidebar = ({ isOpen, setIsOpen }) => {
    const location = useLocation();
    const user = useSelector(selectCurrentUser);
    const { data: sidebarRes, isLoading } = useGetSidebarQuery();

    const menuItems = sidebarRes?.data || [];

    return (
        <aside 
            className={`fixed left-0 top-0 z-40 h-screen flex flex-col transition-all duration-300 ease-in-out bg-white text-slate-600 border-r border-slate-200 ${
                isOpen ? 'w-60' : 'w-16'
            }`}
        >
            {/* Sidebar Brand Header */}
            <div className={`flex items-center h-14 md:h-16 bg-white border-b border-slate-100 gap-3 ${isOpen ? 'px-4' : 'justify-center px-2'}`}>
                <img
                    src="/images/logo-bms.png"
                    alt="Baitul Maal Santri"
                    className="w-9 h-9 object-contain shrink-0"
                />
                {isOpen && (
                    <div className="overflow-hidden min-w-0 leading-tight">
                        <span className="text-sm font-bold text-[#093c30] tracking-tight whitespace-nowrap truncate block">
                            Baitul Maal Santri
                        </span>
                        <span className="text-[11px] text-slate-500 tracking-wide block font-medium">
                            e-Panyeppen
                        </span>
                    </div>
                )}
            </div>

            {/* Navigation List */}
            <nav className="flex-1 py-3 space-y-0.5 overflow-y-auto no-scrollbar">
                {isLoading ? (
                    <div className="flex justify-center p-4">
                        <div className="w-5 h-5 border-2 border-[#093c30] border-t-transparent rounded-full animate-spin"></div>
                    </div>
                ) : menuItems.map((item, idx) => {
                    if (item.is_divider) {
                        return <div key={idx} className="h-px bg-slate-100 my-2 mx-4" />;
                    }

                    const IconComponent = IconMap[item.icon] || Settings;

                    if (item.children && item.children.length > 0) {
                        return (
                            <SubMenu 
                                key={item.id || idx} 
                                item={{...item, icon: IconComponent}} 
                                isOpen={isOpen} 
                                location={location} 
                            />
                        );
                    }

                    const isActive = location.pathname === item.path;
                    return (
                        <Link
                            key={item.id || item.path || idx}
                            to={item.path}
                            className={`flex items-center ${isOpen ? 'px-5 gap-3' : 'justify-center px-2'} py-2.5 text-[13px] font-medium transition-colors group relative ${
                                isActive 
                                    ? 'bg-slate-700 text-white font-semibold' 
                                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
                            }`}
                        >
                            <IconComponent className={`w-4 h-4 shrink-0 ${isActive ? 'text-slate-200' : 'text-slate-400 group-hover:text-slate-700'}`} />
                            {isOpen && (
                                <span className="truncate">
                                    {item.name}
                                </span>
                            )}
                            {!isOpen && (
                                <div className="absolute left-full ml-3 px-2 py-1 bg-slate-800 text-white text-xs rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 shadow-md">
                                    {item.name}
                                </div>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Sidebar User Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                <div className={`flex items-center gap-2.5 overflow-hidden ${isOpen ? '' : 'justify-center'}`}>
                    <div className="w-7 h-7 rounded-full bg-emerald-50 border border-emerald-200 text-[#093c30] flex items-center justify-center font-bold text-xs shrink-0">
                        {user?.name?.[0] || 'U'}
                    </div>
                    {isOpen && (
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-800 truncate">{user?.name || 'Administrator'}</p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-tight truncate">{user?.role || 'Admin Pusat'}</p>
                        </div>
                    )}
                </div>
            </div>
        </aside>
    );
};

const SubMenu = ({ item, isOpen, location }) => {
    const isChildActive = item.children?.some(child => location.pathname === child.path);
    const [isExpanded, setIsExpanded] = useState(isChildActive);

    return (
        <div className="space-y-0.5">
            <button
                type="button"
                onClick={() => isOpen && setIsExpanded(!isExpanded)}
                className={`w-full flex items-center ${isOpen ? 'px-5 gap-3' : 'justify-center px-2'} py-2.5 text-[13px] font-medium transition-colors group relative ${
                    isChildActive 
                        ? 'text-slate-900 font-semibold bg-slate-100/80' 
                        : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
                }`}
            >
                <item.icon className={`w-4 h-4 shrink-0 ${isChildActive ? 'text-slate-800' : 'text-slate-400 group-hover:text-slate-700'}`} />
                {isOpen && (
                    <>
                        <span className="truncate flex-1 text-left">
                            {item.name}
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${isExpanded ? 'rotate-180 text-slate-600' : 'text-slate-400'}`} />
                    </>
                )}
                {!isOpen && (
                    <div className="absolute left-full ml-3 px-2 py-1 bg-slate-800 text-white text-xs rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 shadow-md">
                        {item.name}
                    </div>
                )}
            </button>

            {isOpen && isExpanded && (
                <div className="relative space-y-0.5 py-0.5">
                    <div className="absolute left-7 top-1 bottom-1 w-0.5 bg-slate-200/80 pointer-events-none" />
                    {item.children.map((child, idx) => {
                        const isActive = location.pathname === child.path;
                        return (
                            <Link
                                key={idx}
                                to={child.path}
                                className={`w-full flex items-center gap-2.5 pl-11 pr-5 py-2 text-xs font-medium transition-colors ${
                                    isActive 
                                        ? 'bg-slate-700 text-white font-semibold' 
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
                                }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isActive ? 'bg-white' : 'bg-slate-300'}`} />
                                <span className="truncate">{child.name}</span>
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default Sidebar;
