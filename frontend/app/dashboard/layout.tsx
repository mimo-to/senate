import Sidebar from '@/components/Sidebar';

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-gray-900">
            <div className="hidden md:flex md:w-64 md:flex-col">
                <Sidebar />
            </div>
            <div className="flex flex-1 flex-col overflow-y-auto">
                <main className="flex-1 p-8">
                    {children}
                </main>
            </div>
        </div>
    );
}
