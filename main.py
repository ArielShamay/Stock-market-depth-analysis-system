import os
from crewai import Agent
from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv
from crewai_tools import SerperDevTool, ScrapeWebsiteTool
from crewai_tools import SerperDevTool, ScrapeWebsiteTool, FileReadTool, FileWriteTool

load_dotenv()
api_key = os.getenv("GOOGLE_API_KEY")

# 1. The Fast Brain (For routine tasks: coding, testing)
llm_fast = ChatGoogleGenerativeAI(
    model="gemini-3-flash-preview",
    verbose=True,
    temperature=0.5,
    google_api_key=api_key
)

# 2. The Smart Brain (For management, architecture, complex planning)
llm_smart = ChatGoogleGenerativeAI(
    model="gemini-3-pro-preview",
    verbose=True,
    temperature=0.7, # Slightly higher creativity for managers
    google_api_key=api_key
)

print("🚦 Performing dual system check...")

# Quick check to ensure both models are responsive
try:
    print("1. Checking Fast Model...")
    res_fast = llm_fast.invoke("Say 'Fast' in one word.")
    print(f"   ✅ Response: {res_fast.content}")

    print("2. Checking Smart Model...")
    res_smart = llm_smart.invoke("Say 'Smart' in one word.")
    print(f"   ✅ Response: {res_smart.content}")
    
    print("\n🎉 Hybrid System is ready! Starting agent construction...")

except Exception as e:
    print(f"\n❌ Error: {e}")

   
print("👷 Building the Product Manager...")

# Defining the Product Manager Agent
product_manager = Agent(
    role='Product Manager',
    goal='Analyze customer requirements and define the project scope clearly',
    backstory="""You are an experienced Product Manager at a leading software firm. 
    Your expertise lies in taking high-level customer ideas and transforming them 
    into precise requirement documents that developers can work with. 
    You prioritize ensuring the final product meets the business needs.""",
    verbose=True,            # Show thinking process in terminal
    allow_delegation=True,   # Can delegate tasks to others
    llm=llm_smart            # Using the "Smart" brain for high-level thinking
)

print(f"✅ Agent '{product_manager.role}' created successfully!")
print("🏗️  Initializing Tools & Building the Architect...")

# Initialize the tools
search_tool = SerperDevTool()
scrape_tool = ScrapeWebsiteTool()

# Defining the Software Architect Agent
architect = Agent(
    role='Software Architect',
    goal='Research and design a robust, scalable technical architecture',
    backstory="""You are a visionary Senior Software Architect.
    You love to find the latest and greatest technologies (libraries, frameworks)
    that fit the specific needs of the project.
    You don't just guess; you search the web, read documentation, and make
    data-driven decisions about the tech stack.""",
    verbose=True,
    allow_delegation=False, # The architect does the research themselves
    llm=llm_smart,          # Needs the smart brain for planning
    tools=[search_tool, scrape_tool] # 🛠️ Giving them the power to search & read
)

print(f"✅ Agent '{architect.role}' created successfully!")
print("💻 Initializing File Tools & Building the Senior Developer...")

# Initialize file management tools
file_read_tool = FileReadTool()
file_write_tool = FileWriteTool()

# Defining the Senior Developer Agent
senior_developer = Agent(
    role='Senior Developer',
    goal='Write efficient, clean, and error-free Python code based on specifications',
    backstory="""You are a Senior Python Developer with years of experience.
    You take the architectural design and translate it into working code.
    You care deeply about code quality, clean syntax, and proper error handling.
    You are the only one who actually writes the .py files to the disk.""",
    verbose=True,
    allow_delegation=False, # Developers focus on code, not management
    llm=llm_fast,           # Code generation is fast, so we use the Fast Brain!
    tools=[file_read_tool, file_write_tool] # 🛠️ Giving them "Hands" to write files
)

print(f"✅ Agent '{senior_developer.role}' created successfully!")
print("🕵️  Building the QA Engineer...")

# Defining the QA Engineer Agent
qa_engineer = Agent(
    role='Software Quality Assurance Engineer',
    goal='Ensure the code is bug-free and meets design standards',
    backstory="""You are a meticulous QA Engineer. 
    You have an eagle eye for detail. You check the code produced by the developer,
    looking for logic errors, syntax issues, or missing requirements.
    You don't accept "good enough" - you want perfection.""",
    verbose=True,
    allow_delegation=True,  # Can ask the developer to fix things
    llm=llm_smart,          # Using the smart brain to catch tricky bugs
    tools=[file_read_tool, file_write_tool]
)

print(f"✅ Agent '{qa_engineer.role}' created successfully!")
